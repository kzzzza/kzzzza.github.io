---
title: 基于力估计的力位混合控制在人形机器人中的应用
tags: [Note,Summary,Robot]
index_img: /img/wallpaper02.png
banner_img: /img/wallpaper02.png
date: 2026-5-12 19:00:00
author: kzzzza
hide: false                          # 全部页隐藏文章
archive: false                       # 只在首页隐藏
sticky: 50                         # 文章优先级，数字越大在首页越靠前
---

<div class="lang-content" data-lang="zh">

> 十六篇论文，五条技术路线，一个通用方程

---

**摘要**: 人形机器人在家庭、医院、办公室等人类环境中部署时，面临一个共同的控制挑战：它需要既施加精确的接触力（擦拭白板、开启柜门），又在碰撞时柔顺退让（避免损坏物体或伤害人类）。实现这一切的前提，是机器人必须同时感知和控制"力"与"位置"——即力位混合控制。然而，力传感器成本高、易损坏、难以覆盖多接触点，使得"无力传感器的力估计"成为该领域的核心基础设施。本文梳理 2024–2026 年力位混合控制从分治走向统一的技术演进，聚焦三条核心脉络：(1) 阻抗方程 $F = K\Delta x$ 如何成为通用控制接口，在 18 个月内完成从二进制模式切换到连续柔顺调节的跃迁；(2) 力估计的五条技术路线——MLP 状态估计、PINN 物理约束、关节柔性模型、动力学结构网络、CFM 生成式概率推断——各自的精度边界与适用场景；(3) 从四足到人形的跨形态泛化，以及在柔顺交互、静音行走、极端力自适应等场景中的实际部署。最后，我们指出尚未解决的关键挑战：多点力协调、全三维力/力矩建模、统一评测基准、以及物理约束与学习策略深度融合这一最令人兴奋的研究方向。

---

## 1. 为什么人形机器人需要力位混合控制

人形机器人区别于固定基座机械臂的本质特征在于：浮动基座、高重心、多接触、强欠驱动。这些特征使得纯粹的位置控制策略在大量真实场景中失效。

考虑三个典型任务。**擦拭白板**：末端执行器必须维持稳定的法向接触力——太轻无法擦除字迹，太重可能损坏板面或机器人关节。**开启按压式柜门**：柜门触发机构的行程仅约 3 mm，视觉几乎无法察觉；机器人必须感知到反作用力的建立，并持续施力直至机构触发。**人机物理交互**：当操作者推动机器人手臂进行示教时，机器人必须以可预测的柔顺性退让，而非用最大力矩抵抗。

这些任务的共同需求是：**同时控制位置和力**。

经典机器人学早在四十年前就给出了理论框架。Raibert 与 Craig (1981) 提出混合位置/力控制 [Raibert1981]，将任务空间分解为位置控制子空间和力控制子空间。Hogan (1984) 提出阻抗控制 [Hogan1984]，不直接控制力或位置，而是调节二者之间的动态关系：

$$
\pmb{F} = K(\mathbf{x} - \mathbf{x}^{des}) + D(\dot{\mathbf{x}} - \dot{\mathbf{x}}^{des}) + M(\ddot{\mathbf{x}} - \ddot{\mathbf{x}}^{des})
$$

这一公式奠定了此后四十年力位混合控制的理论基石。然而，经典方法面临三个现实瓶颈：(1) 需要精确的机器人动力学模型，而人形机器人的模型辨识极为困难；(2) 依赖力/力矩传感器，这类传感器成本高、信噪比低、在冲击下易损坏，且难以覆盖所有可能的接触点；(3) 多接触场景下力分布存在冗余零空间，启发式的单效应器导纳方案 [Kajita2010, Murooka2022] 无法协调全身力分配。

转折点出现在 2024 年。Portela 等人 [Portela2024] 在 CoRL 2024 上首次证明：强化学习（RL）策略可以在**不使用任何力传感器**的条件下，仅凭关节编码器和 IMU 等本体感知信号，学习在四足机械臂上施加精确的末端力（误差 5–10 N）。这一工作开启了"学习型力位混合控制"的研究浪潮。在随后的 18 个月里，该方向经历了从"分治"到"统一"的快速演进，并在 2025–2026 年迎来了人形机器人上的集中爆发。

---

## 2. 一个方程统一一切：从模式切换到连续柔顺

2024 至 2025 年间，力位混合控制的控制接口经历了三次关键抽象升级。理解这三次跳跃，就理解了该领域在方法论上的核心进展。

### 2.1 Portela2024 —— 破冰：首次学习型全身力控制

![Portela2024 Fig.1](/img/image_blog/fp/portela2024-fig1-force-control-demo.jpg)
*图：Portela 等人的全身力控制策略。上：柔顺交互；中：全身力施加；下：阻抗控制遥操作。[Portela2024]*

Portela 等人 [Portela2024] 在 Unitree B1 四足 + Z1 机械臂平台上训练了一个 PPO 策略。该策略接收四类命令：末端位置 $p_{ee}^{cmd}$（球坐标）、末端力 $F^{cmd}$（笛卡尔，$\pm 70\text{N}$）、基座速度 $v_{base}^{cmd}$、以及一个**二进制模式标志** $C^f \in \{0,1\}$。当 $C^f = 0$ 时，策略执行位置跟踪（导航至抓取点）；当 $C^f = 1$ 时，策略切换为力跟踪（推、拉、按压）。

力训练的关键创新在于：仿真中不建模真实接触几何，而是用一个弹簧-阻尼势场 $F_e = K_p^{ext}(\mathbf{x}_s - \mathbf{x}_g) + K_d^{ext}(\dot{\mathbf{x}}_s - \dot{\mathbf{x}}_g)$ 在末端施加虚拟外力，创造了多样化的力交互场景。策略内部包含一个 MLP 状态估计器，从 30 步观测历史中预测外力、末端位置和基座速度。

实验结果具有标志性意义：力跟踪误差 5–10 N，全身协调将工作空间体积扩大 59%，最大拉力 90 N（远超机械臂额定载荷 36 N）。通过将末端力命令设为零，策略展现出重力补偿的柔顺模式——操作者可以像摆动物理弹簧一样拖动机器人手臂。

但该方法的局限同样明显：用户必须在位置模式和力模式之间**显式切换**。这意味着策略无法在擦拭白板时同时跟踪运动方向和调节法向力——而这恰恰是混合力位控制的经典需求。

### 2.2 Zhi2025 —— 统一：一个方程，四种模式

![Zhi2025 Fig.1](/img/image_blog/fp/zhi2025-fig1-unified-policy.jpg)
*图：Zhi 等人的统一力位策略。上：力位控制行为（位置跟踪、力施加、柔顺交互）；中：力感知模仿学习；下：四足与人形机器人验证。[Zhi2025]*

Zhi 等人 [Zhi2025] 在 CoRL 2025 上的工作从根本上解决了模式切换问题。他们的核心洞察是：所有控制模式——位置控制、力控制、阻抗控制、混合力位控制——都可以从一个阻抗控制框架中导出。

给定位置命令 $\mathbf{x}^{cmd}$ 和力命令 $F^{cmd}$，在外部扰动 $F^{ext}$ 和被动反作用力 $F^{react}$ 的作用下，末端执行器的目标位置为：

$$
\mathbf{x}^{target} = \mathbf{x}^{cmd} + \frac{\mathbf{F}^{ext} + (\mathbf{F}^{cmd} - \mathbf{F}^{react})}{K}
$$

这一简洁的公式统一了四种基本行为：

- **位置控制**：$F^{ext}=0, F^{cmd}=0 \implies \mathbf{x}^{target} = \mathbf{x}^{cmd}$（直接跟踪命令位置）
- **力控制**：$F^{cmd}$ 施加于环境，$F^{react}$ 逐步增大至与 $F^{cmd}$ 平衡，最终 $\mathbf{x}^{target} \to \mathbf{x}^{cmd}$
- **阻抗控制**：仅受外力 $F^{ext}$ 作用，末端以刚度 $K$ 柔顺退让
- **混合力位控制**：沿运动切向跟踪位置，沿法向施加力命令 $F_{\perp}^{cmd}$

该公式同样被推广到基座速度控制：$\mathbf{v}_{base}^{target} = \mathbf{v}_{base}^{cmd} + \frac{\mathbf{F}_{base}^{ext} + (\mathbf{F}_{base}^{cmd} - \mathbf{F}_{base}^{react})}{D}$。在人形机器人上，当外力抵消速度命令时，机器人停止行走并通过身体倾斜维持平衡。

Zhi 等人的策略在 Unitree B2-Z1 四足机械臂和 Unitree G1 人形机器人上均完成了验证——这是该方向首次交叉形态部署。更关键的是，他们展示了力信息对模仿学习的价值：用策略内置的力估计器采集力感知示教数据，训练扩散策略（Diffusion Policy），在擦拭白板、开启/关闭柜门、遮挡抽屉四项任务上将成功率平均提升 39.5%（0.22 → 0.58, 0.36 → 0.70, 0.30 → 0.72, 0.30 → 0.76）。在视觉被遮挡的抽屉任务中，纯视觉基线成功率仅 0.30，加入力估计后提升至 0.76——充分证明了力信息在视觉退化场景中的不可替代性。

### 2.3 FACET2025 —— 连续：柔顺成为一个"旋钮"

FACET [Xu2025] 将抽象层级再推进一步：控制接口不再是力/位置命令，而是阻抗参数本身——$(x_{des}, K, D)$。策略被训练来模仿一个虚拟质量-弹簧-阻尼器系统的动力学行为，$F_{ext} = K(x - x_{des}) + D(\dot{x} - \dot{x}_{des})$。通过调节刚度 $K$ 和阻尼 $D$，单一策略可以覆盖从"绳子牵引"级柔顺（引导示教）到"拉 10 kg 负载"级刚硬的整个频谱。

技术上的关键贡献是混合时间尺度的参考目标积分：

$$
x_{ref}(t) = x_{des} + \int_0^t \frac{1}{D}(F_{ext} - K(x - x_{des}))dt
$$

通过混合开环（仅设置点）、闭环（完全阻抗）和中等积分尺度，FACET 在柔顺性和跟踪稳定性之间找到了平衡点。实验验证跨越三种形态（Unitree Go2 四足、G1 人形、B1+Z1 机械臂），在柔顺模式下实现 80% 碰撞冲量降低，并承受 200 Ns 的外部冲量而不失稳。

### 2.4 三次跳跃的逻辑

回顾 18 个月的演进：控制接口从"两个按钮"→"一个方程"→"一个旋钮"。每次抽象都降低了复杂度维度，同时增强了功能表达能力。这一演进的核心推动力是**阻抗控制公式的通用性**——同一个 $F = K\Delta x$，在 Portela 中是奖励目标，在 Zhi 中是命令转化规则，在 FACET 中是策略需要模仿的参考动力学。阻抗方程是该领域的"通用语言"。

---

## 3. 不用力传感器，如何"感知"力？

力位混合控制的前提是获取力信息。既然不依赖力传感器，力估计的质量就成为整个系统的精度天花板。现有方法可以分为五条技术路线。

### 3.1 路线一：MLP 状态估计器（Portela → Zhi → FACET）

这是学习型力控的主流方案。在 RL 训练循环中，策略包含一个 MLP 状态估计器，从观测历史 $o_{t-H:t}$ 中预测外部力 $\hat{F}_{ext}$，并以仿真中的真实外力作为监督信号（MSE 损失）。估计器与 Actor-Critic 联合训练。

这一方案的优势在于简洁：与 RL 训练无缝衔接，不需要额外的网络设计或物理知识。Zhi 等人 [Zhi2025] 的估计器还同时预测末端位置和基座速度，实现了"世界坐标系下的末端位置估计"，使策略能在工作空间边界处自然触发全身协调行为。

然而，纯 MLP 估计存在精度天花板。Portela 和 Zhi 均报告 5–10 N 的估计误差，且 Sim-to-Real gap 显著——真实硬件上的力估计在 Y 轴方向的偏差尤为突出。部分原因是 MLP 缺乏物理一致性约束：它学到的可能是"关节角度模式 → 力"的统计相关性，而非因果的动力学关系，因此在训练分布外泛化能力有限。

### 3.2 路线二：物理信息约束（QuietWalk）

![QuietWalk Fig.3](/img/image_blog/fp/quietwalk2026-fig3-pinn-structure.jpg)
*图：QuietWalk 的 PINN 架构。DynamicsKAN 学习 $M(q)$，PotentialKAN 学习 $V(q)$，Sequence-Net 学习 $\tau_{eff}$，通过逆动力学约束和 DLS 反解估计 GRF。[Hu2026]*

QuietWalk [Hu2026] 代表了力估计的另一极：用物理信息神经网络（PINN）将逆动力学一致性嵌入损失函数，从根本上改变估计的可靠性。

其 GRF 预测器的核心设计如下。输入为本体感知历史 $[q; \dot{q}; \ddot{q}] \in \mathbb{R}^{3n}$（$n=29$，6 帧 50Hz），输出为双侧法向地面反力 $f_z = [f_z^{(L)}, f_z^{(R)}]^T$。网络架构避免了完全黑箱拟合：DynamicsKAN 学习惯性矩阵 $M(q)$（通过因子分解保证对称正定性），PotentialKAN 学习标量势能 $V(q)$ 并设 $G(q) = \nabla_q V(q)$，Sequence-Net 学习有效广义驱动力 $\tau_{eff}$。从这些结构化输出出发，通过阻尼最小二乘反解接触力：

$$
\tau_c = M(q)\ddot{q} + C(q,\dot{q})\dot{q} + G(q) - \tau_{eff},\quad f_{raw} = (J_n J_n^T + \lambda^2 I)^{-1} J_n \tau_c
$$

训练损失联合优化四项：

$$
\mathcal{L} = \lambda_{grf}\mathcal{L}_{grf} + \lambda_{dyn}\mathcal{L}_{dyn} + \lambda_{swing}\mathcal{L}_{swing} + \lambda_{smooth}\mathcal{L}_{smooth}
$$

其中 $\mathcal{L}_{dyn} = \|\tau_c - J_n^\top f_z^{pred}\|^2$ 是关键的逆动力学残差。**消融实验的结果极具说服力**：移除 $\mathcal{L}_{dyn}$（即蜕化为纯监督学习）后，RMSE 从 14.49/14.00 N 骤升至 106.29/79.44 N（6–7 倍恶化），$R^2$ 从 0.9887/0.9899 暴跌至 0.3899/0.6747。移除 $\mathcal{L}_{grf}$（仅保留动力学约束）则导致力的量级标定发生漂移，但时间波形仍与真值吻合良好。

这些结果确立了一个重要原则：**数据驱动可以捕捉力的模式，但只有物理约束能保证力的精度**。两者缺一不可。

### 3.3 路线三：分析模型 + 互补滤波（SEIKO）

SEIKO [Rouxel2024] 代表了模型驱动路线。其核心思想是：真实的关节位置控制并非绝对刚性——结构弯曲和 PD 控制的内部阻抗产生了可建模的柔性。将每个关节显式建模为弹簧 $\tau^{flex} = K(\theta^{cmd} - \theta^{flex})$，关节位置命令与接触力之间的关系变为确定性的线性映射。结合力传感器的互补滤波 $\tilde{\lambda}^{read}(t+\Delta t) = \alpha(\tilde{\lambda}^{read}(t) + \Delta\lambda^{flex}) + (1-\alpha)\lambda^{read}$，SEIKO 在 Talos 人形机器人上以 500 Hz（QP 求解仅 0.40 ms）实现了多接触力跟踪。

该方法的优势在于计算效率极高、有清晰的物理语义、且鲁棒性好（对模型误差不敏感，因为 QP 只依赖导数的近似方向）。局限在于准静态假设限制了其对动态运动的适用性。

### 3.4 路线四：动力学结构网络（ABD-NET）

![ABD-NET Fig.2](/img/image_blog/fp/abdnet2026-fig2-architecture.jpg)
*图：ABD-NET 在四足机器人上的架构示意。(a) 逐连杆观测编码；(b) 动力学信息传递（叶到根，模仿 ABA 惯性聚合）；(c) 动作解码。[Shin2026]*

ABD-NET [Shin2026] 从网络架构层面提供了一种全新思路：不显式估计力，而是让策略网络本身的结构反映前向动力学的计算图。具体地，采用 Articulated Body Algorithm (ABA) 的叶到根惯性传播模式：每个连杆 $i$ 从子连杆聚合贡献 $\mathbf{v}_j^a$，形成自己的连杆表征 $\mathbf{v}_i = \text{softplus}(\mathbf{z}_i + \mathbf{B}_i) + \sum_{j\in CH(i)} \mathbf{v}_j^a$，动作从父连杆表征解码。这一设计不是显式估计力，但使网络天然理解"力矩如何沿运动链传播"——在动力学偏移（50% 质量增加）下保留 85% 性能，而 Transformer 基线仅保留 60%。

### 3.5 路线五：CFM 生成式概率推断（SixthSense）

![SixthSense Fig.1](/img/image_blog/fp/sixthsense-fig1-concept.jpg)
*图：SixthSense 概念总览。通过本体感知推断全身接触力场，为下游控制和决策提供通用感知基础。[Chen2026]*

前四条路线有一个共同局限：它们仅处理足底接触（QuietWalk/ABD-NET）、已知末端接触（MLP 估计器/SEIKO），或间接建模力而非直接估计（ABD-NET）。Chen 等人的 SixthSense [Chen2026] 提出了一条全新路线：将全身力估计建模为**生成式概率推断问题**，输出机器人表面所有 30 个连杆的概率接触掩码和六维力/力矩。

**核心方法**。SixthSense 将机器人表面离散化为 N 个子区域（Unitree G1 上 N=30），每步预测接触掩码 $\mathbf{M}_t \in [0,1]^N$ 和力场 $\mathbf{F}_t \in \mathbb{R}^{N \times 6}$，最终估计通过掩码门控 $\tilde{\mathbf{F}}_t^{(i)} = \mathbb{1}[\mathbf{M}_t^{(i)} > \delta] \odot \mathbf{F}_t^{(i)}$ 得到。观测输入与前四条路线一致：仅使用关节位置、速度、力矩和 IMU 信号，完全不依赖力传感器。

关键创新在于使用**条件流匹配（Conditional Flow Matching, CFM）**替代确定性回归。CFM 学习一个时变速度场 $\mathbf{v}_\theta$，将高斯噪声逐步演化为目标接触分布：

$$
\hat{\mathbf{x}}_{k+1} = \hat{\mathbf{x}}_k + \Delta t \mathbf{v}_\theta(\mathbf{x}_k, t_k; \mathbf{c}), \quad k = 0, \dots, K-1
$$

其中 $\mathbf{x}$ 为接触块（H×N×6），$\mathbf{c}$ 为 50 帧本体感知历史。这一演化过程可解释为 $\mathbf{v}_\theta$ 反复度量当前 $(\mathbf{x}, \mathbf{c})$ 对的不一致性并给出修正方向——收敛时 $\mathbf{v}_\theta \to 0$，接触估计与本体感知达成局部物理相容。

![SixthSense Fig.3](/img/image_blog/fp/sixthsense-fig3-architecture.jpg)
*图：SixthSense 架构。CFM 主干 + 双头解码器（接触掩码头 + 力场头），从本体感知观测窗口渐进推断全身接触掩码和外部力场。[Chen2026]*

模型采用共享主干 + 双头解码器设计：一个 CFM 编码器捕获共享的接触语义，两个轻量注意力头分别解码接触概率和力场。训练损失联合优化四项：$\mathcal{L} = \mathcal{L}_{mask} + \mathcal{L}_{wrench} + \mathcal{L}_{consistency} + \mathcal{L}_{sparsity}$，其中 consistency 项抑制非接触区的虚假力信号，sparsity 项鼓励稀疏接触。

框架还包含一个深刻洞察：**控制器鲁棒性决定接触可观测性**。接触鲁棒的策略（通过域随机化训练）对外部扰动的本体感知响应更一致、信息量更大——反之，不鲁棒的策略产生的数据在训练力估计器时会导致更高的误报率。消融实验定量验证了这一双向耦合。

**关键结果**。在 Unitree G1 上的实验覆盖站立、行走和全身运动跟踪三类任务。力估计精度：大小误差 1.7–2.1 N，方向误差 17–29°，力矩大小误差 0.3–0.7 N·m（表见 3.6 节）。接触检测：站立下检测率 84.2% 且误报仅 0.4%，±0.1s 时间容差下命中率 85–98%。

最令人印象深刻的发现是**零样本多点接触泛化**。仅在单点接触数据上训练的 CFM 模型，在多点同时接触场景下检测率达 89.3%——而同等容量的确定性 MLP 骤降至 17.2%。MLP 在单点接触上可达 99.7% 的检测率，但在多点模糊下完全崩溃，因为其确定性映射无法表示多模态后验。CFM 通过基于流的采样自然维护多样假设。与模型基方法（GMO [Haddadin2017]、CPF [Manuelli2016]）的对比同样突出：CPF 的误报率随接触点数指数增长（5 点时达 85.8%），SixthSense 仅 17.0%。

![SixthSense Fig.12](/img/image_blog/fp/sixthsense-fig12-real-results.jpg)
*图：真实 Unitree G1 上的接触力场估计。(a) 预测接触掩码 M ∈ [0,1]^{50×30}；(b) 预测力场量级 ‖W‖；(c) 最终估计的接触位置和力大小。[Chen2026]*

**在五条路线中的定位**。SixthSense 是唯一实现全身多点力估计的路线。其概率输出天然提供不确定性量化，适合与贝叶斯决策或风险感知 MPC 结合。主要局限是推理延迟（~500ms vs MLP 的 <1ms）和连杆级空间分辨率。将 CFM 条件从纯本体感知扩展到视觉、语言等模态，并加速推理至实时水平，是该路线的关键下一步。

### 3.6 五条路线的精度光谱

| 方法 | 力估计精度 | 物理一致性 | 计算开销 | 适用场景 |
|------|----------|----------|---------|---------|
| MLP 状态估计 | 5–10 N | 无保证 | 低（推理内嵌 RL） | 粗粒度操作 |
| PINN + 逆动力学 | $R^2$=0.99 | 强（动力学残差约束） | 中（离线训练 + 冻结推理） | 精密力控、安全关键 |
| 关节柔性 + QP | 依赖模型精度 | 强（显式物理模型） | 极低（0.4 ms/QP） | 准静态多接触 |
| 动力学结构 GNN | 不直接估计力 | 中等（软正则化） | 中（GNN 推理） | 策略学习效率提升 |
| CFM 生成式 | 1.7–2.1 N（大小） | 中等（CFM 收敛隐式约束） | 较高（~500ms/步） | 全身多点感知、pHRI |

目前尚未出现将这五条路线的优势结合的工作——例如用 PINN 级精度的力估计器为 RL 策略提供奖励信号（QuietWalk 已做到），同时用 CFM 的全身感知覆盖非足底接触（SixthSense 已做到），再让策略网络采用 ABD-NET 式的动力学结构（三者的融合将产生一个既精确又全面的力感知 + 力控制框架）。

---

## 4. 应用一 —— 柔顺交互：从刚性跟踪到可控柔顺

力估计是实现柔顺控制的基础设施。在 2025 年，该方向出现了两种形成鲜明对比的技术方案。

### 4.1 SoftMimic —— 从示例中学习柔顺

![SoftMimic Fig.2](/img/image_blog/fp/softmimic2025-fig2-cma-framework.jpg)
*图：SoftMimic 的柔顺全身控制框架。左：离线 IK 求解器从原始参考运动和外力/刚度参数生成增强柔顺数据集 $D_{aug}$；右：RL 策略观察原始参考但被奖励匹配增强柔顺目标。[Margolis2025]*

Margolis 等人 [Margolis2025] 的 SoftMimic 解决了一个具体问题：基于 RL 的人形运动跟踪策略天然是"僵硬"的——任何偏离参考运动的偏差都被奖励函数视为需强行纠正的误差，导致机器人在意外接触时施加不受控制的巨大力量。

SoftMimic 的方案分两步。第一步，**柔顺运动增强（CMA）**：使用微分 IK 求解器离线生成一个增强数据集 $D_{aug}$。对于每个运动片段，按速度加权概率采样外力事件，求解满足柔顺末端行为（$\mathbf{p}_{i,des} = \mathbf{p}_{i,ref} + \frac{1}{K_{cmd}^t}\mathbf{F}_i$）的全身姿态，同时保持足部放置、CoM 稳定和运动风格。不可行的力指令被过滤掉。第二步，**RL 训练**：策略观察原始参考运动 $q_{ref}$，但被奖励匹配增强柔顺目标 $q_{aug}$——这迫使策略从本体感知中推断外力，并选择合适的柔顺策略。

这一设计的关键洞察是：**策略的柔顺程度由高层激励（奖励函数）决定，而非底层 PD 增益**。即便使用固定的中等 PD 增益，策略也能通过有意制造位置误差来调节力输出。SoftMimic 在 Unitree G1 上实现了 40–1000 N/m 的刚度范围，验证了站立、行走、取物、倒水、跳舞等动作的可控柔顺。以同一段 20 cm 箱子抓取动作为参考，策略成功泛化到不同宽度的箱子，并始终保持一致的轻柔挤压力。

### 4.2 CHIP —— 后见之明：一行修改，无需增强

![CHIP Fig.3](/img/image_blog/fp/chip2025-fig3-comparison.jpg)
*图：三种柔顺跟踪策略训练方案对比。(a) CHIP —— 修改输入空间中的稀疏跟踪目标（后见扰动），奖励基于原始参考计算；(b) GentleHumanoid —— 修改奖励计算中的关键点目标；(c) SoftMimic —— 编辑完整运动学参考轨迹以考虑末端扰动。[Chen2025]*

CHIP [Chen2025]（NVIDIA）以一种优雅的方式将 SoftMimic 的复杂度大幅降低。其核心洞察来自对训练过程的重新审视：

- SoftMimic 的做法：修改参考运动 $q_{ref}$（密集、需保可行性）→ 用于奖励计算
- CHIP 的做法：**修改跟踪目标** $g$（稀疏、无可行性约束）→ 仅用于策略输入

具体地，训练时在末端施加随机扰动力 $f_i$，将跟踪目标修改为 $g_{hind-ptb} = g - f/k$。策略看到的目标被"反向偏移"了扰动量，但奖励仍基于原始参考计算。策略学到的行为是："如果我看到目标被偏移了，说明有力在作用，我应该柔顺退让以匹配原始参考下的奖励。"部署时不再施加扰动——策略接收柔顺系数 $1/k$ 和本体感知，自主推断外力并产生柔顺动作。

这一方法的最大优势是**可扩展性**：不需要离线 IK 求解器、不需要为每个运动片段生成增强数据、不需要修改奖励函数。它作为即插即用模块可直接集成到任何基于关键点的运动跟踪框架中。CHIP 在擦拭、开门、搬运箱子、推车、书写等任务上保持了与 SoftMimic 相当的柔顺控制质量，同时支持多机器人协同抓取（全局 3 点跟踪 + 柔顺抓取规划）。

### 4.3 两种范式的启示

SoftMimic 和 CHIP 代表了数据驱动柔顺控制的两种哲学：**离线精心准备** vs **在线智能扰动**。前者用计算换精度，后者用设计换效率。从实践角度看，CHIP 的可扩展性优势使其更可能成为未来大规模运动数据集上训练柔顺人形策略的默认方案。

---

## 5. 应用二 —— 静音行走：力感知驱动的低噪声运动

足地冲击是人形和四足机器人在室内部署时的主要噪声源。QuietWalk [Hu2026] 和 MUTE [Cao2025] 从不同精度层次解决了这一问题，它们之间的对比清晰地展示了"从运动学代理到动力学直接建模"的升级路径。

### 5.1 MUTE —— 运动学代理方案

MUTE [Cao2025] 在 Unitree Go1 四足机器人上引入了"安静因子" $\beta \in [0,1]$，将足端接触速度的平方作为惩罚项：$r_{quiet} = -\beta \cdot \|v_{foot}^{contact}\|^2$。配合 LSTM 步态周期优化网络，MUTE 在瓷砖地面上实现了约 8 dBA 的噪声降低（MNL 64.80 dBA vs DreamWaQ 72.58 dBA）。

然而，惩罚足端速度是一种**间接代理**：它假设低接触速度必定意味着低冲击力。这一假设在某些情况下成立，但并不精确——快速的轻触和慢速的重踏可能产生完全不同的力和噪声，而速度代理无法区分。

### 5.2 QuietWalk —— 物理信息直接方案

![QuietWalk Fig.1](/img/image_blog/fp/quietwalk2026-fig1-footwear.jpg)
*图：QuietWalk 在仿真和真实 Unitree G1 人形机器人上的跨鞋具验证：barefoot、滑板鞋、运动鞋、高跟鞋。[Hu2026]*

QuietWalk [Hu2026] 用其 PINN GRF 预测器替代了速度代理。具体地，将冻结的 GRF 预测器作为 RL 训练回路中的"物理奖励评判器"，直接惩罚预测的冲击力：

$$
r_{impact} = -\alpha((f_z^{(L)})^2 + (f_z^{(R)})^2)
$$

在 Unitree G1 人形机器人上以 1.2 m/s 行走（barefoot，四种地面平均），QuietWalk 实现平均噪声级（MNL）降低 7.17 dB（89.47 → 82.30 dBA），峰值噪声级（PNL）降低 4.98 dB。降噪效果具有表面依赖性——在混凝土和地毯上改善更大，在木地板和瑜伽垫上改善较小（后者本身具有更高的阻尼）。

更重要的发现来自跨鞋具实验。QuietWalk 系统性测试了 barefoot、滑板鞋、运动鞋和高跟鞋四种条件在四种地面上的噪声表现。结果显示：高缓冲/高阻尼的鞋具（滑板鞋、运动鞋）趋于降低噪声，而高跟鞋由于高接触刚度和短接触时间显著增加噪声——最不利组合（高跟鞋 × 木地板）与最有利组合（运动鞋 × 瑜伽垫）之间的噪声差异接近 **20 dB**。这一量级差异说明鞋具-地面的接触动力学是静音行走的关键变量，而当前的力控策略在高刚度/低阻尼接触条件下仍面临挑战。

### 5.3 从代理到直接建模

MUTE（脚速惩罚）和 QuietWalk（GRF 直接惩罚）之间的演进，是力位混合控制领域中一个具有普遍意义的范式跃迁：**运动学代理只能间接逼近力的效果，而物理信息力估计能直接优化力的本身**。QuietWalk 的消融实验有力地支持了这一观点——一旦移除逆动力学约束，GRF 预测的 $R^2$ 从 0.99 跌至 0.39，意味着失去了物理约束的数据驱动模型将产生不可靠的力信号，进而污染 RL 奖励并导致训练不稳定。

---

## 6. 前沿 —— 力自适应与极端工况

### 6.1 极端力扰动下的全身控制

![HAFO Fig.1](/img/image_blog/fp/hafo2025-fig1-overview.jpg)
*图：HAFO 双智能体力自适应框架。(a) 策略训练——上下身解耦的双智能体 RL，引入多种显式动力学扰动；(b) 策略部署——基于遥操作的人形机器人控制系统。[Dong2025]*

当前大多数学习型力控方法在温和的力扰动（<70 N，准静态）下进行训练和评估。HAFO [Dong2025] 将力自适应的边界推向了极端工况。

HAFO 采用双智能体架构：下层策略负责鲁棒运动（速度命令驱动），上层策略负责精确的上肢操作（参考轨迹跟踪）。两者共享状态空间以保持协调。关键技术创新是使用**虚拟弹簧-阻尼器系统**显式建模外部拉力：

$$
m\ddot{x} = K_p(x_{des} - x) + K_d(\dot{x}_{des} - \dot{x}) + f_{ext}
$$

通过逐步调节骨盆的期望位置 $x_{des}^{pelvis}$，系统精确调节绳索拉力。约束残差动作空间（$\theta_t^{target} = \theta_t^{ref} + a_t^u$，$|a_t^u| \le \Delta$）防止双智能体的对抗性训练崩溃。

实验结果展示了该框架的鲁棒性：(1) 每只手 30 N 外力下保持上肢运动跟踪误差 0.41 rad vs 基线 0.74 rad；(2) 横向 250 N 推力（0.2 s 脉冲）下快速恢复平衡；(3) **首次实现绳索悬挂状态下的人形机器人稳定控制**——策略自主完成地面运动与悬挂状态之间的切换，无需显式状态机。这一能力对人形机器人在高空作业等危险环境中的应用具有先导意义。

FALCON [Zhang2025] 在移动操作方向上推进了类似目标：单一策略在施加 60 N 末端力的同时保持行走稳定。力反馈对平衡维持至关重要——消融实验显示，无力估计模块时，机器人在大力接触下发生倾覆。

### 6.2 模型方法与学习方法的完整光谱

将本综述中所有方法按"模型驱动 vs 数据驱动"维度排列，可以看到一条从纯模型到纯学习的完整光谱：

- **纯模型端**：SEIKO（QP，500 Hz，准静态）→ 自适应力控 MPC（L1 + NMPC，200 Hz）→ 全身逆动力学 MPC（扭矩级优化，80 Hz，Fatrop 求解器 [Molnar2025]）
- **混合端**：Opt2Skill（轨迹优化生成参考 + IL 蒸馏为实时策略 [Liu2024]）
- **纯学习端**：Portela（二值切换）→ Zhi（统一方程）→ FACET（阻抗参考）→ SoftMimic（IK 增强学习）→ CHIP（在线扰动，即插即用）

一个关键的观察是：**目前不存在成功的"模型预测 + 学习残差"混合方案**用于力控。即，没有人将模型预测控制（提供约束满足和长时域规划）与学习残差策略（处理模型不确定性和非结构化环境）结合起来处理力位混合控制。考虑到两个端点各自的局限——模型方法受限于准静态假设和已知接触序列，学习方法受限于 ~5–10 N 的力估计精度——这一空白代表了一个高价值的研究机会。

---

## 7. 挑战与展望

综合上述 16 篇论文的集体研究发现，以下挑战构成了未来 2–3 年的研究前沿。

### 已识别的研究空白

1. **多点力协调**: SixthSense [Chen2026] 已将多点力估计推进到零样本泛化阶段，但多点力的全身协调分配优化仍是开放问题。需要同时用身体支撑、手臂推门的场景——多点力估计 + 全身力分配优化——尚无完整方案。Zhi 等人 [Zhi2025] 和 SEIKO [Rouxel2024] 均将此列为明确的未来工作方向。

2. **全三维力/力矩建模**: QuietWalk 只建模法向 GRF 分量。大多数 RL 方法只跟踪笛卡尔 3D 力。SixthSense 的六维力场是该方向的重要突破，但其力矩精度（17–35° 方向误差）仍有较大提升空间。切向摩擦力、力矩——对开门、拧螺丝等任务至关重要——有待更深入集成到学习型力控框架中。

3. **统一评测基准**: 每篇论文自定任务、自定指标（擦拭成功率、力误差 N、降噪 dBA）。该领域迫切需要标准化的力位控制 benchmark——类似 ImageNet 之于计算机视觉的作用。

4. **安全保证**: FACET/SoftMimic/CHIP 的柔顺调节是经验性的。机器人仍可能在策略估计失败时施加危险力量。形式化的力边界和无源性保证——尤其是在人机物理交互场景中——是部署的前提条件。

5. **高频力控**: 50 Hz 控制环过滤了 >100 Hz 的冲击瞬态。精密装配、抛光等需要高频力调制的应用目前不可行。

6. **力感知长时域规划**: 所有当前方法都是反应式的——估计力 → 立即补偿。没有任何工作将力估计集成到长时域模型预测控制中 [Molnar2025] 的逆动力学 MPC 为这一融合提供了最接近的基础，但其末端力约束目前是开环命令而非估计反馈。

### 最令人兴奋的融合方向

我们认为，未来 2–3 年最有前景的方向是**物理信息力估计与学习型全身控制的深度融合**。具体而言：

- **力估计层**：采用 QuietWalk 式的 PINN、ABD-NET 式的动力学结构化网络、或 SixthSense 式的 CFM 生成式推断，分别提供 $R^2 \approx 0.99$ 的足底力精度或全身多点概率力估计
- **控制层**：采用 Zhi/FACET/CHIP 式的统一阻抗框架，将力估计转化为连续柔顺调节和全身协调
- **规划层**：将上述闭环力估计集成到逆动力学 MPC 框架中，实现力感知的长时域预测控制

这三个层次的集成，将使人形机器人能够在非结构化人类环境中安全、精确、自主地完成接触密集型任务——从擦拭桌面到协助搬运，从而真正走入人类的工作和生活空间。

---

## 参考文献

- [Raibert1981] Raibert, M.H. & Craig, J.J. (1981). Hybrid Position/Force Control of Manipulators. *ASME Journal of Dynamic Systems, Measurement, and Control*.
- [Hogan1984] Hogan, N. (1984). Impedance Control: An Approach to Manipulation. *American Control Conference*.
- [Kajita2010] Kajita, S. et al. (2010). Biped Walking Stabilization Based on Linear Inverted Pendulum Tracking. *IEEE/RSJ IROS*.
- [Murooka2022] Murooka, M., Morisawa, M., & Kanehiro, F. (2022). Centroidal Trajectory Generation and Stabilization Based on Preview Control for Humanoid Multi-Contact Motion. *IEEE RA-L*.
- [Portela2024] Portela, T., Margolis, G.B., Ji, Y., & Agrawal, P. (2024). Learning Force Control for Legged Manipulation. *CoRL 2024*. arXiv:2405.01402.
- [Zhi2025] Zhi, P., Li, P., Yin, J., Jia, B., & Huang, S. (2025). Learning a Unified Policy for Position and Force Control in Legged Loco-Manipulation. *CoRL 2025*. arXiv:2505.20829.
- [Xu2025] Xu, B., Weng, H., Lu, Q., Gao, Y., & Xu, H. (2025). FACET: Force-Adaptive Control via Impedance Reference Tracking for Legged Robots. arXiv:2505.06883.
- [Rouxel2024] Rouxel, Q., Ivaldi, S., & Mouret, J.-B. (2024). Multi-Contact Whole-Body Force Control for Position-Controlled Robots. *IEEE RA-L*. arXiv:2312.16465.
- [Hu2026] Hu, H., Feng, L., Chen, S., et al. (2026). QuietWalk: Physics-Informed RL for GRF-Aware Humanoid Locomotion Under Diverse Footwear. arXiv:2604.23702.
- [Shin2026] Shin, S., Ren, K., Xiong, X., & Hanna, J.P. (2026). Articulated-Body Dynamics Network: Dynamics-Grounded Prior for Robot Learning. arXiv:2603.19078.
- [Margolis2025] Margolis, G.B., Wang, M., Fey, N., & Agrawal, P. (2025). SoftMimic: Learning Compliant Whole-body Control from Examples. arXiv:2510.17792.
- [Chen2025] Chen, S., Cao, Z., Luo, Z., et al. (2025). CHIP: Adaptive Compliance for Humanoid Control through Hindsight Perturbation. arXiv:2512.14689.
- [Cao2025] Cao, Z., Nie, B., Zhang, Y., & Gao, Y. (2025). Minimizing Acoustic Noise: Enhancing Quiet Locomotion for Quadruped Robots in Indoor Applications. arXiv:2506.23114.
- [Dong2025] Dong, C., Xu, H., Feng, W., et al. (2025). HAFO: A Force-Adaptive Control Framework for Humanoid Robots in Intense Interaction Environments. arXiv:2511.20275.
- [Zhang2025] Zhang, Y., Yuan, Y., Gurunath, P., et al. (2025). FALCON: Learning Force-Adaptive Humanoid Loco-Manipulation. arXiv:2505.06776.
- [Molnar2025] Molnar, L., Cheng, J., Fadini, G., et al. (2025). Whole-Body Inverse Dynamics MPC for Legged Loco-Manipulation. arXiv:2511.19709.
- [Liu2024] Liu, F., Gu, Z., Cai, Y., et al. (2024). Opt2Skill: Imitating Dynamically-feasible Whole-Body Trajectories for Versatile Humanoid Loco-Manipulation. arXiv:2409.20514.
- [Sombolestan2023] Sombolestan, M. & Nguyen, Q. (2023). Adaptive Force-Based Control of Dynamic Legged Locomotion over Uneven Terrain. *IEEE/RSJ IROS*. arXiv:2307.04030.
- [Murooka2025] Murooka, M., Fukumitsu, K., Hamze, M., et al. (2025). Whole-body Multi-contact Motion Control for Humanoid Robots Based on Distributed Tactile Sensors. arXiv:2505.19580.
- [Chen2026] Chen, X., Xu, X., Ning, Y., Shi, L., Yu, J., Zhang, Y., Qian, S., Xiang, L., Chen, J., Wan, Y., & Zhang, H. (2026). SixthSense: Task-Agnostic Proprioception-Only Whole-Body Wrench Estimation for Humanoids. arXiv.
- [Haddadin2017] Haddadin, S., De Luca, A., & Albu-Schäffer, A. (2017). Robot Collisions: A Survey on Detection, Isolation, and Identification. *IEEE Transactions on Robotics*, 33(6):1292–1312.
- [Manuelli2016] Manuelli, L. & Tedrake, R. (2016). Localizing External Contact Using Proprioceptive Sensors: The Contact Particle Filter. *IEEE/RSJ IROS*.

---

> **字数统计**: ~5500 字（含参考文献） · **引用论文**: 16 篇 · **覆盖时间范围**: 1981–2026

</div>

<div class="lang-content" data-lang="en">

> Sixteen Papers, Five Technical Routes, One Universal Equation

---

**Abstract**: When deployed in homes, hospitals, and offices, humanoid robots face a shared control challenge: they must exert precise contact forces (wiping whiteboards, opening cabinets) while yielding compliantly upon unexpected collisions (to avoid damaging objects or injuring humans). The prerequisite for achieving both is simultaneous perception and control of *force* and *position* — i.e., hybrid force-position control. However, force/torque sensors are costly, fragile, and difficult to distribute across multiple contact points, making "force estimation without dedicated sensors" a foundational infrastructure problem for the field. This survey traces the technical evolution of hybrid force-position control from partitioned to unified approaches during 2024–2026, focusing on three threads: (1) how the impedance equation $F = K\Delta x$ became a universal control interface, transitioning from binary mode-switching to continuous compliance modulation within 18 months; (2) five force estimation paradigms — MLP state estimation, PINN-based physics constraints, joint flexibility models, dynamics-structured networks, and CFM generative probabilistic inference — their respective precision boundaries and application domains; (3) cross-embodiment generalization from quadrupeds to humanoids, and real-world deployments in compliant interaction, quiet locomotion, and extreme-force adaptation. We conclude by identifying unresolved challenges: multi-point force coordination, full 3D force/torque modeling, unified evaluation benchmarks, and — most excitingly — the deep integration of physics-constrained learning with learned control policies.

---

## 1. Why Humanoid Robots Need Hybrid Force-Position Control

Humanoid robots differ from fixed-base manipulators in essential ways: floating base, high center of mass, multiple contacts, and severe underactuation. These characteristics cause pure position control strategies to fail across a wide range of real-world scenarios.

Consider three representative tasks. **Whiteboard wiping**: the end-effector must maintain a stable normal contact force — too light and it fails to erase; too heavy and it may damage the board surface or robot joints. **Opening a push-latch cabinet**: the latch travel is only about 3 mm, nearly invisible to vision; the robot must sense the buildup of reaction force and continue applying force until the latch triggers. **Physical human-robot interaction**: when an operator pushes the robot's arm for kinesthetic teaching, the robot must yield with predictable compliance rather than resisting with maximum torque.

What these tasks share is the need to **control both position and force simultaneously**.

Classical robotics provided the theoretical framework over forty years ago. Raibert and Craig (1981) proposed hybrid position/force control [Raibert1981], decomposing task space into position-controlled and force-controlled subspaces. Hogan (1984) proposed impedance control [Hogan1984], which does not directly control force or position, but rather regulates the dynamic relationship between them:

$$
\pmb{F} = K(\mathbf{x} - \mathbf{x}^{des}) + D(\dot{\mathbf{x}} - \dot{\mathbf{x}}^{des}) + M(\ddot{\mathbf{x}} - \ddot{\mathbf{x}}^{des})
$$

This equation has served as the theoretical cornerstone of hybrid force-position control for four decades. However, classical methods face three practical bottlenecks: (1) they require accurate robot dynamics models, which are notoriously difficult to identify for humanoid robots; (2) they depend on force/torque sensors that are expensive, suffer from low signal-to-noise ratios, are fragile under impact, and cannot cover all possible contact points; (3) multi-contact force distribution involves a redundancy nullspace, and heuristic single-effector admittance schemes [Kajita2010, Murooka2022] cannot coordinate whole-body force allocation.

The turning point arrived in 2024. Portela et al. [Portela2024] demonstrated for the first time at CoRL 2024 that a reinforcement learning (RL) policy can, **without using any force sensors**, learn to exert precise end-effector forces (error 5–10 N) on a legged manipulator using only proprioceptive signals such as joint encoders and IMU. This work launched a wave of research on learned hybrid force-position control. Over the subsequent 18 months, the field underwent rapid evolution from "partitioned" to "unified" approaches, culminating in a concentrated burst of results on humanoid robots in 2025–2026.

---

## 2. One Equation to Unify Everything: From Mode Switching to Continuous Compliance

Between 2024 and 2025, the control interface for hybrid force-position control underwent three critical abstraction upgrades. Understanding these three leaps is key to grasping the core methodological progress in the field.

### 2.1 Portela2024 — Breaking the Ice: First Learned Whole-Body Force Control

![Portela2024 Fig.1](/img/image_blog/fp/portela2024-fig1-force-control-demo.jpg)
*Figure: Whole-body force control policy of Portela et al. Top: compliant interaction; Middle: whole-body force exertion; Bottom: impedance-controlled teleoperation. [Portela2024]*

Portela et al. [Portela2024] trained a PPO policy on a Unitree B1 quadruped + Z1 arm platform. The policy receives four types of commands: end-effector position $p_{ee}^{cmd}$ (spherical coordinates), end-effector force $F^{cmd}$ (Cartesian, $\pm 70\text{N}$), base velocity $v_{base}^{cmd}$, and a **binary mode flag** $C^f \in \{0,1\}$. When $C^f = 0$, the policy performs position tracking (navigating to a grasp point); when $C^f = 1$, it switches to force tracking (pushing, pulling, pressing).

The key innovation in force training lies in not modeling realistic contact geometry in simulation. Instead, a spring-damper potential field $F_e = K_p^{ext}(\mathbf{x}_s - \mathbf{x}_g) + K_d^{ext}(\dot{\mathbf{x}}_s - \dot{\mathbf{x}}_g)$ applies virtual external forces at the end-effector, creating diverse force-interaction scenarios. The policy internally contains an MLP state estimator that predicts external forces, end-effector position, and base velocity from a 30-step observation history.

The experimental results are landmark: force tracking error of 5–10 N, whole-body coordination expanding workspace volume by 59%, and a maximum pulling force of 90 N (far exceeding the arm's rated payload of 36 N). By setting the end-effector force command to zero, the policy exhibits a gravity-compensated compliant mode — an operator can drag the robot arm as if swinging a physical spring.

However, the limitation is equally clear: the user must **explicitly switch** between position mode and force mode. This means the policy cannot simultaneously track motion direction and regulate normal force when wiping a whiteboard — which is precisely the classical requirement of hybrid force-position control.

### 2.2 Zhi2025 — Unification: One Equation, Four Modes

![Zhi2025 Fig.1](/img/image_blog/fp/zhi2025-fig1-unified-policy.jpg)
*Figure: Zhi et al.'s unified force-position policy. Top: force-position control behaviors (position tracking, force exertion, compliant interaction); Middle: force-aware imitation learning; Bottom: validation on quadruped and humanoid robots. [Zhi2025]*

Zhi et al. [Zhi2025], at CoRL 2025, fundamentally resolved the mode-switching problem. Their core insight: all control modes — position control, force control, impedance control, hybrid force-position control — can be derived from a single impedance control framework.

Given a position command $\mathbf{x}^{cmd}$ and force command $F^{cmd}$, under external disturbance $F^{ext}$ and passive reaction force $F^{react}$, the end-effector target position is:

$$
\mathbf{x}^{target} = \mathbf{x}^{cmd} + \frac{\mathbf{F}^{ext} + (\mathbf{F}^{cmd} - \mathbf{F}^{react})}{K}
$$

This compact formula unifies four fundamental behaviors:

- **Position control**: $F^{ext}=0, F^{cmd}=0 \implies \mathbf{x}^{target} = \mathbf{x}^{cmd}$ (directly track the commanded position)
- **Force control**: $F^{cmd}$ applied to the environment, $F^{react}$ gradually increases until balancing $F^{cmd}$, with $\mathbf{x}^{target} \to \mathbf{x}^{cmd}$
- **Impedance control**: under external force $F^{ext}$ only, the end-effector yields compliantly with stiffness $K$
- **Hybrid force-position control**: track position along the motion tangent while applying force command $F_{\perp}^{cmd}$ along the normal

The formula is likewise generalized to base velocity control: $\mathbf{v}_{base}^{target} = \mathbf{v}_{base}^{cmd} + \frac{\mathbf{F}_{base}^{ext} + (\mathbf{F}_{base}^{cmd} - \mathbf{F}_{base}^{react})}{D}$. On the humanoid robot, when external forces cancel the velocity command, the robot stops walking and maintains balance through body leaning.

Zhi et al.'s policy was validated on both the Unitree B2-Z1 legged manipulator and the Unitree G1 humanoid — the first cross-embodiment deployment in this direction. More critically, they demonstrated the value of force information for imitation learning: using the policy's built-in force estimator to collect force-aware demonstration data, they trained a Diffusion Policy that improved average success rates by 39.5% across four tasks — whiteboard wiping (0.22→0.58), cabinet opening/closing (0.36→0.70), drawer occlusion (0.30→0.72), and another drawer variant (0.30→0.76). In the visually occluded drawer task, the pure vision baseline achieved only 0.30 success, while adding force estimation raised it to 0.76 — compelling evidence for the irreplaceability of force information in vision-degraded scenarios.

### 2.3 FACET2025 — Continuity: Compliance Becomes a "Knob"

FACET [Xu2025] pushes the abstraction one step further: the control interface is no longer force/position commands, but the impedance parameters themselves — $(x_{des}, K, D)$. The policy is trained to imitate the dynamic behavior of a virtual mass-spring-damper system, $F_{ext} = K(x - x_{des}) + D(\dot{x} - \dot{x}_{des})$. By adjusting stiffness $K$ and damping $D$, a single policy covers the entire spectrum from "string-pulling" compliance (guidance for teaching) to "10 kg payload" stiffness.

The key technical contribution is mixed-timescale reference target integration:

$$
x_{ref}(t) = x_{des} + \int_0^t \frac{1}{D}(F_{ext} - K(x - x_{des}))dt
$$

By blending open-loop (setpoint only), closed-loop (full impedance), and intermediate integration scales, FACET finds a balance between compliance and tracking stability. Experimental validation spans three embodiments (Unitree Go2 quadruped, G1 humanoid, B1+Z1 arm), achieving 80% collision impulse reduction in compliant mode and withstanding 200 Ns external impulses without instability.

### 2.4 The Logic of the Three Leaps

Reviewing the 18-month evolution: the control interface went from "two buttons" → "one equation" → "one knob." Each abstraction reduced dimensionality while increasing functional expressiveness. The driving force behind this evolution is the **universality of the impedance control formula** — the same $F = K\Delta x$ serves as the reward target in Portela, the command transformation rule in Zhi, and the reference dynamics the policy must imitate in FACET. The impedance equation is the *lingua franca* of the field.

---

## 3. How to "Sense" Force Without Force Sensors?

The prerequisite for hybrid force-position control is access to force information. Since force sensors are not relied upon, the quality of force estimation becomes the precision ceiling for the entire system. Existing methods can be categorized into five technical approaches.

### 3.1 Approach 1: MLP State Estimator (Portela → Zhi → FACET)

This is the mainstream approach in learned force control. Within the RL training loop, the policy includes an MLP state estimator that predicts external forces $\hat{F}_{ext}$ from the observation history $o_{t-H:t}$, using ground-truth external forces from simulation as supervision (MSE loss). The estimator is trained jointly with the Actor-Critic.

The advantage of this approach is its simplicity: it integrates seamlessly with RL training, requiring no additional network design or physics knowledge. Zhi et al. [Zhi2025]'s estimator also jointly predicts end-effector position and base velocity, achieving "end-effector position estimation in world coordinates," enabling the policy to naturally trigger whole-body coordination near workspace boundaries.

However, pure MLP estimation has a precision ceiling. Both Portela and Zhi report 5–10 N estimation errors, and the Sim-to-Real gap is significant — force estimation on real hardware shows particularly pronounced deviations along the Y-axis. One contributing factor is the lack of physics consistency constraints in MLPs: what they learn may be statistical correlations of "joint angle patterns → force" rather than causal dynamic relationships, limiting out-of-distribution generalization.

### 3.2 Approach 2: Physics-Informed Constraints (QuietWalk)

![QuietWalk Fig.3](/img/image_blog/fp/quietwalk2026-fig3-pinn-structure.jpg)
*Figure: QuietWalk's PINN architecture. DynamicsKAN learns $M(q)$, PotentialKAN learns $V(q)$, Sequence-Net learns $\tau_{eff}$. GRF is estimated through inverse dynamics constraints and damped least-squares inversion. [Hu2026]*

QuietWalk [Hu2026] represents the opposite pole of force estimation: embedding inverse dynamics consistency into the loss function via Physics-Informed Neural Networks (PINNs), fundamentally altering estimation reliability.

The core design of its GRF predictor is as follows. The input is a proprioceptive history $[q; \dot{q}; \ddot{q}] \in \mathbb{R}^{3n}$ ($n=29$, 6 frames at 50 Hz), and the output is bilateral normal ground reaction forces $f_z = [f_z^{(L)}, f_z^{(R)}]^T$. The network architecture avoids pure black-box fitting: DynamicsKAN learns the inertia matrix $M(q)$ (guaranteeing symmetry and positive definiteness through factorization), PotentialKAN learns the scalar potential energy $V(q)$ with $G(q) = \nabla_q V(q)$, and Sequence-Net learns the effective generalized actuation force $\tau_{eff}$. From these structured outputs, contact forces are solved via damped least-squares:

$$
\tau_c = M(q)\ddot{q} + C(q,\dot{q})\dot{q} + G(q) - \tau_{eff},\quad f_{raw} = (J_n J_n^T + \lambda^2 I)^{-1} J_n \tau_c
$$

The training loss jointly optimizes four terms:

$$
\mathcal{L} = \lambda_{grf}\mathcal{L}_{grf} + \lambda_{dyn}\mathcal{L}_{dyn} + \lambda_{swing}\mathcal{L}_{swing} + \lambda_{smooth}\mathcal{L}_{smooth}
$$

where $\mathcal{L}_{dyn} = \|\tau_c - J_n^\top f_z^{pred}\|^2$ is the critical inverse dynamics residual. **The ablation results are compelling**: removing $\mathcal{L}_{dyn}$ (i.e., degenerating to pure supervised learning) causes RMSE to surge from 14.49/14.00 N to 106.29/79.44 N (6–7× degradation), and $R^2$ to plummet from 0.9887/0.9899 to 0.3899/0.6747. Removing $\mathcal{L}_{grf}$ (retaining only dynamics constraints) causes force magnitude calibration to drift, though temporal waveforms still match ground truth well.

These results establish an important principle: **data-driven methods can capture force patterns, but only physics constraints can guarantee force accuracy**. Both are indispensable.

### 3.3 Approach 3: Analytical Model + Complementary Filtering (SEIKO)

SEIKO [Rouxel2024] represents the model-driven approach. Its core idea: real joint position control is not perfectly rigid — structural compliance and the internal impedance of PD control introduce modelable flexibility. By explicitly modeling each joint as a spring $\tau^{flex} = K(\theta^{cmd} - \theta^{flex})$, the relationship between joint position commands and contact forces becomes a deterministic linear mapping. Combined with complementary filtering of force sensor readings $\tilde{\lambda}^{read}(t+\Delta t) = \alpha(\tilde{\lambda}^{read}(t) + \Delta\lambda^{flex}) + (1-\alpha)\lambda^{read}$, SEIKO achieves multi-contact force tracking at 500 Hz (QP solve time of only 0.40 ms) on the Talos humanoid robot.

The method's strengths lie in its extremely high computational efficiency, clear physical semantics, and robustness (insensitive to model errors, since the QP relies only on approximate derivative directions). The limitation is that the quasi-static assumption restricts its applicability to dynamic motions.

### 3.4 Approach 4: Dynamics-Structured Networks (ABD-NET)

![ABD-NET Fig.2](/img/image_blog/fp/abdnet2026-fig2-architecture.jpg)
*Figure: Architecture schematic of ABD-NET on a quadruped robot. (a) Per-link observation encoding; (b) Dynamics message passing (leaf-to-root, mimicking ABA inertial aggregation); (c) Action decoding. [Shin2026]*

ABD-NET [Shin2026] offers a fundamentally new perspective at the network architecture level: rather than explicitly estimating forces, it makes the policy network's structure itself reflect the computational graph of forward dynamics. Concretely, it adopts the leaf-to-root inertial propagation pattern of the Articulated Body Algorithm (ABA): each link $i$ aggregates contributions $\mathbf{v}_j^a$ from child links to form its own link representation $\mathbf{v}_i = \text{softplus}(\mathbf{z}_i + \mathbf{B}_i) + \sum_{j\in CH(i)} \mathbf{v}_j^a$, with actions decoded from parent link representations. This design does not explicitly estimate forces, but makes the network inherently understand "how torques propagate along kinematic chains" — retaining 85% performance under dynamics shift (50% mass increase), compared to 60% for a Transformer baseline.

### 3.5 Approach 5: CFM Generative Probabilistic Inference (SixthSense)

![SixthSense Fig.1](/img/image_blog/fp/sixthsense-fig1-concept.jpg)
*Figure: SixthSense concept overview. Inferring whole-body contact wrench fields from proprioception, providing a universal perception foundation for downstream control and decision-making. [Chen2026]*

The first four approaches share a common limitation: they only handle foot contact (QuietWalk/ABD-NET), known end-effector contact (MLP estimator/SEIKO), or model forces indirectly rather than directly estimate them (ABD-NET). Chen et al.'s SixthSense [Chen2026] proposes an entirely new route: casting whole-body force estimation as a **generative probabilistic inference problem**, outputting probabilistic contact masks and 6D wrench for all 30 links across the robot's surface.

**Core method**. SixthSense discretizes the robot surface into N sub-regions (N=30 on Unitree G1), predicting per-step contact masks $\mathbf{M}_t \in [0,1]^N$ and wrench fields $\mathbf{F}_t \in \mathbb{R}^{N \times 6}$, with the final estimate gated by the mask: $\tilde{\mathbf{F}}_t^{(i)} = \mathbb{1}[\mathbf{M}_t^{(i)} > \delta] \odot \mathbf{F}_t^{(i)}$. The observation inputs are consistent with the first four approaches: only joint positions, velocities, torques, and IMU signals — no force sensors whatsoever.

The key innovation is using **Conditional Flow Matching (CFM)** in place of deterministic regression. CFM learns a time-varying velocity field $\mathbf{v}_\theta$ that gradually evolves Gaussian noise into the target contact distribution:

$$
\hat{\mathbf{x}}_{k+1} = \hat{\mathbf{x}}_k + \Delta t \mathbf{v}_\theta(\mathbf{x}_k, t_k; \mathbf{c}), \quad k = 0, \dots, K-1
$$

where $\mathbf{x}$ is the contact block (H×N×6) and $\mathbf{c}$ is a 50-frame proprioceptive history. This evolution process can be interpreted as $\mathbf{v}_\theta$ repeatedly measuring the inconsistency of the current $(\mathbf{x}, \mathbf{c})$ pair and providing a correction direction — at convergence, $\mathbf{v}_\theta \to 0$, and the contact estimate achieves local physical compatibility with the proprioceptive observations.

![SixthSense Fig.3](/img/image_blog/fp/sixthsense-fig3-architecture.jpg)
*Figure: SixthSense architecture. CFM backbone + dual-head decoder (contact mask head + wrench field head), progressively inferring whole-body contact masks and external wrench fields from proprioceptive observation windows. [Chen2026]*

The model adopts a shared backbone + dual-head decoder design: a CFM encoder captures shared contact semantics, and two lightweight attention heads decode contact probability and wrench field respectively. The training loss jointly optimizes four terms: $\mathcal{L} = \mathcal{L}_{mask} + \mathcal{L}_{wrench} + \mathcal{L}_{consistency} + \mathcal{L}_{sparsity}$, where the consistency term suppresses spurious force signals in non-contact regions, and the sparsity term encourages sparse contacts.

The framework also contains a profound insight: **controller robustness determines contact observability**. Contact-robust policies (trained via domain randomization) produce more consistent and informative proprioceptive responses to external disturbances — conversely, non-robust policies generate data that lead to higher false positive rates when training the force estimator. Ablation experiments quantitatively verify this bidirectional coupling.

**Key results**. Experiments on Unitree G1 cover standing, walking, and whole-body motion tracking. Force estimation accuracy: magnitude error 1.7–2.1 N, direction error 17–29°, torque magnitude error 0.3–0.7 N·m (see table in Section 3.6). Contact detection: 84.2% detection rate with only 0.4% false positives during standing, 85–98% hit rate within ±0.1s temporal tolerance.

The most impressive finding is **zero-shot multi-contact generalization**. A CFM model trained exclusively on single-contact data achieves 89.3% detection in multi-point simultaneous contact scenarios — while an equivalent-capacity deterministic MLP collapses to 17.2%. MLPs can reach 99.7% detection on single contacts but completely break down under multi-contact ambiguity because their deterministic mapping cannot represent multimodal posteriors. CFM naturally maintains diverse hypotheses through flow-based sampling. Comparisons with model-based methods (GMO [Haddadin2017], CPF [Manuelli2016]) are similarly striking: CPF's false positive rate grows exponentially with contact points (85.8% at 5 points), while SixthSense remains at only 17.0%.

![SixthSense Fig.12](/img/image_blog/fp/sixthsense-fig12-real-results.jpg)
*Figure: Contact wrench field estimation on the real Unitree G1. (a) Predicted contact mask M ∈ [0,1]^{50×30}; (b) Predicted wrench field magnitude ‖W‖; (c) Final estimated contact positions and force magnitudes. [Chen2026]*

**Positioning among the five approaches**. SixthSense is the only route achieving whole-body multi-point force estimation. Its probabilistic output naturally provides uncertainty quantification, suitable for integration with Bayesian decision-making or risk-aware MPC. Key limitations are inference latency (~500ms vs. MLP's <1ms) and link-level spatial resolution. Extending CFM conditioning from pure proprioception to visual, linguistic, and other modalities, and accelerating inference to real-time, are the critical next steps for this route.

### 3.6 The Precision Spectrum of the Five Approaches

| Method | Force Estimation Accuracy | Physics Consistency | Computational Cost | Suitable Scenarios |
|------|----------|----------|---------|---------|
| MLP State Estimation | 5–10 N | None | Low (inference embedded in RL) | Coarse manipulation |
| PINN + Inverse Dynamics | $R^2$=0.99 | Strong (dynamics residual constraint) | Medium (offline training + frozen inference) | Precision force control, safety-critical |
| Joint Flexibility + QP | Model-dependent | Strong (explicit physics model) | Very low (0.4 ms/QP) | Quasi-static multi-contact |
| Dynamics-Structured GNN | No direct force estimation | Moderate (soft regularization) | Medium (GNN inference) | Policy learning efficiency |
| CFM Generative | 1.7–2.1 N (magnitude) | Moderate (CFM convergence implicit constraint) | High (~500ms/step) | Whole-body multi-point sensing, pHRI |

No work to date combines the strengths of all five approaches — for example, using a PINN-grade force estimator to provide reward signals for an RL policy (which QuietWalk already does), while simultaneously using CFM's whole-body perception to cover non-foot contacts (which SixthSense already does), and endowing the policy network with ABD-NET-style dynamics structure (the fusion of all three would yield a force perception + control framework that is both precise and comprehensive).

---

## 4. Application I — Compliant Interaction: From Rigid Tracking to Controllable Compliance

Force estimation is the infrastructure that enables compliant control. In 2025, two sharply contrasting technical approaches emerged in this direction.

### 4.1 SoftMimic — Learning Compliance from Examples

![SoftMimic Fig.2](/img/image_blog/fp/softmimic2025-fig2-cma-framework.jpg)
*Figure: SoftMimic's compliant whole-body control framework. Left: offline IK solver generates an augmented compliant dataset $D_{aug}$ from original reference motions with external force/stiffness parameters; Right: RL policy observes the original reference but is rewarded for matching the augmented compliant target. [Margolis2025]*

Margolis et al. [Margolis2025]'s SoftMimic addresses a specific problem: RL-based humanoid motion tracking policies are inherently "stiff" — any deviation from the reference motion is treated by the reward function as an error to be forcefully corrected, causing the robot to exert uncontrolled large forces during unexpected contacts.

SoftMimic's approach has two steps. First, **Compliant Motion Augmentation (CMA)**: an augmented dataset $D_{aug}$ is generated offline using a differential IK solver. For each motion clip, external force events are sampled with velocity-weighted probability, and whole-body poses satisfying compliant end-effector behavior ($\mathbf{p}_{i,des} = \mathbf{p}_{i,ref} + \frac{1}{K_{cmd}^t}\mathbf{F}_i$) are solved while maintaining foot placement, CoM stability, and motion style. Infeasible force commands are filtered out. Second, **RL training**: the policy observes the original reference motion $q_{ref}$, but is rewarded for matching the augmented compliant target $q_{aug}$ — this forces the policy to infer external forces from proprioception and select appropriate compliance strategies.

The key insight of this design: **the degree of compliance is determined by high-level incentives (the reward function), not by low-level PD gains**. Even with fixed moderate PD gains, the policy can modulate force output by intentionally creating position errors. SoftMimic achieves a stiffness range of 40–1000 N/m on the Unitree G1, demonstrating controllable compliance in standing, walking, object retrieval, pouring, and dancing. Using the same 20 cm box-grasping motion as a reference, the policy successfully generalizes to boxes of varying widths while maintaining consistently gentle squeezing forces.

### 4.2 CHIP — Hindsight: One-Line Modification, No Augmentation Needed

![CHIP Fig.3](/img/image_blog/fp/chip2025-fig3-comparison.jpg)
*Figure: Comparison of three compliant tracking policy training schemes. (a) CHIP — modifies sparse tracking targets in input space (hindsight perturbation), reward computed against original reference; (b) GentleHumanoid — modifies keypoint targets in reward computation; (c) SoftMimic — edits the full kinematic reference trajectory to account for end-effector disturbances. [Chen2025]*

CHIP [Chen2025] (NVIDIA) elegantly reduces SoftMimic's complexity by a large margin. Its core insight comes from re-examining the training process:

- SoftMimic's approach: modify the reference motion $q_{ref}$ (dense, must preserve feasibility) → used for reward computation
- CHIP's approach: **modify the tracking target** $g$ (sparse, no feasibility constraint) → used only as policy input

Specifically, random perturbation forces $f_i$ are applied at end-effectors during training, and tracking targets are modified as $g_{hind-ptb} = g - f/k$. The policy perceives targets that have been "counter-offset" by the perturbation, but the reward is still computed against the original reference. The behavior the policy learns is: "If I see targets offset, it means forces are acting; I should yield compliantly so that my motion matches the original reference for reward." At deployment, no perturbations are applied — the policy receives a compliance coefficient $1/k$ and proprioception, autonomously inferring external forces and producing compliant motion.

The primary strength of this method is **scalability**: no offline IK solver, no augmented data generation per motion clip, no modification of the reward function. It integrates as a plug-and-play module into any keypoint-based motion tracking framework. CHIP maintains compliant control quality comparable to SoftMimic on tasks including wiping, door opening, box carrying, cart pushing, and writing, while additionally supporting multi-robot cooperative grasping (global 3-point tracking + compliant grasp planning).

### 4.3 Lessons from Two Paradigms

SoftMimic and CHIP represent two philosophies of data-driven compliant control: **offline meticulous preparation** vs. **online intelligent perturbation**. The former trades computation for precision; the latter trades design for efficiency. From a practical perspective, CHIP's scalability advantage makes it more likely to become the default approach for training compliant humanoid policies on large-scale motion datasets.

---

## 5. Application II — Quiet Locomotion: Force-Aware Low-Noise Motion

Foot-ground impact is the dominant noise source when humanoid and quadruped robots are deployed indoors. QuietWalk [Hu2026] and MUTE [Cao2025] address this problem at different levels of precision, and their comparison clearly illustrates the upgrade path from kinematic proxies to direct dynamics modeling.

### 5.1 MUTE — A Kinematic Proxy Approach

MUTE [Cao2025] introduces a "quietness factor" $\beta \in [0,1]$ on the Unitree Go1 quadruped, penalizing the squared foot contact velocity: $r_{quiet} = -\beta \cdot \|v_{foot}^{contact}\|^2$. Combined with an LSTM gait-cycle optimization network, MUTE achieves approximately 8 dBA noise reduction on tile floor (MNL 64.80 dBA vs. DreamWaQ 72.58 dBA).

However, penalizing foot velocity is an **indirect proxy**: it assumes that low contact velocity necessarily implies low impact force. This assumption holds in some cases but is imprecise — a fast light tap and a slow heavy stomp can produce entirely different forces and noise levels, and a velocity proxy cannot distinguish between them.

### 5.2 QuietWalk — A Physics-Informed Direct Approach

![QuietWalk Fig.1](/img/image_blog/fp/quietwalk2026-fig1-footwear.jpg)
*Figure: QuietWalk's cross-footwear validation in simulation and on a real Unitree G1 humanoid: barefoot, skate shoes, athletic shoes, and high heels. [Hu2026]*

QuietWalk [Hu2026] replaces the velocity proxy with its PINN GRF predictor. Specifically, the frozen GRF predictor serves as a "physics reward critic" inside the RL training loop, directly penalizing predicted impact forces:

$$
r_{impact} = -\alpha((f_z^{(L)})^2 + (f_z^{(R)})^2)
$$

Walking at 1.2 m/s on the Unitree G1 humanoid (barefoot, averaged across four surfaces), QuietWalk achieves a mean noise level (MNL) reduction of 7.17 dB (89.47→82.30 dBA) and a peak noise level (PNL) reduction of 4.98 dB. The noise reduction is surface-dependent — greater improvement on concrete and carpet, smaller on wood and yoga mat (the latter having inherently higher damping).

A more important finding comes from the cross-footwear experiments. QuietWalk systematically tested barefoot, skate shoes, athletic shoes, and high heels on four surfaces. Results show: high-cushioning/high-damping footwear (skate shoes, athletic shoes) tends to reduce noise, while high heels, due to high contact stiffness and short contact duration, significantly increase noise — the noise difference between the worst combination (high heels × wood floor) and the best combination (athletic shoes × yoga mat) approaches **20 dB**. This order-of-magnitude difference indicates that footwear-surface contact dynamics is a critical variable for quiet locomotion, and current force control policies still face challenges under high-stiffness/low-damping contact conditions.

### 5.3 From Proxies to Direct Modeling

The evolution from MUTE (foot velocity penalty) to QuietWalk (direct GRF penalty) is a paradigm shift with broad significance for hybrid force-position control: **kinematic proxies can only indirectly approximate force effects, whereas physics-informed force estimation can directly optimize force itself**. QuietWalk's ablation experiments powerfully support this view — once inverse dynamics constraints are removed, GRF prediction $R^2$ drops from 0.99 to 0.39, meaning a data-driven model deprived of physics constraints produces unreliable force signals, which in turn contaminate RL rewards and cause training instability.

---

## 6. Frontiers — Force Adaptation and Extreme Conditions

### 6.1 Whole-Body Control Under Extreme Force Disturbances

![HAFO Fig.1](/img/image_blog/fp/hafo2025-fig1-overview.jpg)
*Figure: HAFO dual-agent force-adaptive framework. (a) Policy training — dual-agent RL with decoupled upper and lower body, introducing diverse explicit dynamics disturbances; (b) Policy deployment — teleoperation-based humanoid control system. [Dong2025]*

Most current learned force control methods are trained and evaluated under mild force disturbances (<70 N, quasi-static). HAFO [Dong2025] pushes the boundary of force adaptation to extreme conditions.

HAFO employs a dual-agent architecture: the lower-level policy handles robust locomotion (velocity-command driven), while the upper-level policy handles precise upper-body manipulation (reference trajectory tracking). Both share the state space to maintain coordination. The key technical innovation is using a **virtual spring-damper system** to explicitly model external pulling forces:

$$
m\ddot{x} = K_p(x_{des} - x) + K_d(\dot{x}_{des} - \dot{x}) + f_{ext}
$$

By gradually adjusting the desired pelvis position $x_{des}^{pelvis}$, the system precisely regulates cable tension. A constrained residual action space ($\theta_t^{target} = \theta_t^{ref} + a_t^u$, $|a_t^u| \le \Delta$) prevents adversarial training collapse of the dual agents.

Experimental results demonstrate the framework's robustness: (1) maintaining upper-body motion tracking error of 0.41 rad vs. 0.74 rad baseline under 30 N external force per hand; (2) rapid balance recovery under lateral 250 N pushes (0.2 s impulse); (3) **first-ever stable control of a humanoid robot in a cable-suspended state** — the policy autonomously transitions between ground locomotion and suspended states without an explicit state machine. This capability has pioneering significance for deploying humanoid robots in hazardous environments such as high-altitude operations.

FALCON [Zhang2025] advances a similar goal in the mobile manipulation direction: a single policy maintains walking stability while exerting 60 N end-effector forces. Force feedback is critical for balance maintenance — ablation experiments show that without the force estimation module, the robot topples under large-force contact.

### 6.2 The Full Spectrum: Model-Based to Learning-Based Methods

Arranging all methods in this survey along the "model-driven vs. data-driven" axis reveals a complete spectrum from pure model-based to pure learning-based:

- **Pure model-based**: SEIKO (QP, 500 Hz, quasi-static) → adaptive force-control MPC (L1 + NMPC, 200 Hz) → whole-body inverse dynamics MPC (torque-level optimization, 80 Hz, Fatrop solver [Molnar2025])
- **Hybrid**: Opt2Skill (trajectory optimization generates references + IL distillation to real-time policy [Liu2024])
- **Pure learning-based**: Portela (binary switching) → Zhi (unified equation) → FACET (impedance reference) → SoftMimic (IK-augmented learning) → CHIP (online perturbation, plug-and-play)

A critical observation: **no successful "model prediction + learned residual" hybrid scheme currently exists** for force control. That is, no one has combined model predictive control (providing constraint satisfaction and long-horizon planning) with learned residual policies (handling model uncertainty and unstructured environments) for hybrid force-position control. Given the respective limitations of the two endpoints — model-based methods constrained by quasi-static assumptions and known contact sequences, learning-based methods limited by ~5–10 N force estimation accuracy — this gap represents a high-value research opportunity.

---

## 7. Challenges and Outlook

Synthesizing the collective findings of the 16 papers surveyed above, the following challenges constitute the research frontier for the coming 2–3 years.

### Identified Research Gaps

1. **Multi-point force coordination**: SixthSense [Chen2026] has advanced multi-point force estimation to the zero-shot generalization stage, but whole-body coordinated distribution optimization for multiple contact forces remains an open problem. Scenarios requiring simultaneous body support and arm door-pushing — multi-point force estimation + whole-body force distribution optimization — have no complete solution yet. Zhi et al. [Zhi2025] and SEIKO [Rouxel2024] both list this as an explicit future work direction.

2. **Full 3D force/torque modeling**: QuietWalk models only the normal GRF component. Most RL methods track only Cartesian 3D forces. SixthSense's 6D wrench field is an important breakthrough in this direction, but its torque accuracy (17–35° direction error) still has significant room for improvement. Tangential friction forces and torques — critical for tasks like door opening and screw turning — await deeper integration into learned force control frameworks.

3. **Unified evaluation benchmark**: Each paper defines its own tasks and metrics (wiping success rate, force error N, noise reduction dBA). The field urgently needs a standardized force-position control benchmark — analogous to the role ImageNet played for computer vision.

4. **Safety guarantees**: FACET/SoftMimic/CHIP's compliance modulation is empirical. Robots may still exert dangerous forces when policy estimation fails. Formal force bounds and passivity guarantees — especially in physical human-robot interaction scenarios — are prerequisites for deployment.

5. **High-frequency force control**: 50 Hz control loops filter out impact transients above 100 Hz. Applications requiring high-frequency force modulation, such as precision assembly and polishing, are currently infeasible.

6. **Force-aware long-horizon planning**: All current methods are reactive — estimate force → immediately compensate. No work integrates force estimation into long-horizon model predictive control. Molnar et al.'s [Molnar2025] inverse dynamics MPC provides the closest foundation for this fusion, but its end-effector force constraints are currently open-loop commands rather than estimated feedback.

### The Most Exciting Fusion Direction

We believe the most promising direction for the next 2–3 years is the **deep integration of physics-informed force estimation with learned whole-body control**. Specifically:

- **Force estimation layer**: adopt QuietWalk-style PINNs, ABD-NET-style dynamics-structured networks, or SixthSense-style CFM generative inference, providing either foot force accuracy at $R^2 \approx 0.99$ or whole-body multi-point probabilistic force estimation
- **Control layer**: adopt Zhi/FACET/CHIP-style unified impedance frameworks, converting force estimates into continuous compliance modulation and whole-body coordination
- **Planning layer**: integrate the above closed-loop force estimation into inverse dynamics MPC frameworks, enabling force-aware long-horizon predictive control

The integration of these three layers will enable humanoid robots to perform contact-intensive tasks safely, precisely, and autonomously in unstructured human environments — from wiping desks to assisting with carrying — thereby truly entering human workspaces and living spaces.

---

## References

- [Raibert1981] Raibert, M.H. & Craig, J.J. (1981). Hybrid Position/Force Control of Manipulators. *ASME Journal of Dynamic Systems, Measurement, and Control*.
- [Hogan1984] Hogan, N. (1984). Impedance Control: An Approach to Manipulation. *American Control Conference*.
- [Kajita2010] Kajita, S. et al. (2010). Biped Walking Stabilization Based on Linear Inverted Pendulum Tracking. *IEEE/RSJ IROS*.
- [Murooka2022] Murooka, M., Morisawa, M., & Kanehiro, F. (2022). Centroidal Trajectory Generation and Stabilization Based on Preview Control for Humanoid Multi-Contact Motion. *IEEE RA-L*.
- [Portela2024] Portela, T., Margolis, G.B., Ji, Y., & Agrawal, P. (2024). Learning Force Control for Legged Manipulation. *CoRL 2024*. arXiv:2405.01402.
- [Zhi2025] Zhi, P., Li, P., Yin, J., Jia, B., & Huang, S. (2025). Learning a Unified Policy for Position and Force Control in Legged Loco-Manipulation. *CoRL 2025*. arXiv:2505.20829.
- [Xu2025] Xu, B., Weng, H., Lu, Q., Gao, Y., & Xu, H. (2025). FACET: Force-Adaptive Control via Impedance Reference Tracking for Legged Robots. arXiv:2505.06883.
- [Rouxel2024] Rouxel, Q., Ivaldi, S., & Mouret, J.-B. (2024). Multi-Contact Whole-Body Force Control for Position-Controlled Robots. *IEEE RA-L*. arXiv:2312.16465.
- [Hu2026] Hu, H., Feng, L., Chen, S., et al. (2026). QuietWalk: Physics-Informed RL for GRF-Aware Humanoid Locomotion Under Diverse Footwear. arXiv:2604.23702.
- [Shin2026] Shin, S., Ren, K., Xiong, X., & Hanna, J.P. (2026). Articulated-Body Dynamics Network: Dynamics-Grounded Prior for Robot Learning. arXiv:2603.19078.
- [Margolis2025] Margolis, G.B., Wang, M., Fey, N., & Agrawal, P. (2025). SoftMimic: Learning Compliant Whole-body Control from Examples. arXiv:2510.17792.
- [Chen2025] Chen, S., Cao, Z., Luo, Z., et al. (2025). CHIP: Adaptive Compliance for Humanoid Control through Hindsight Perturbation. arXiv:2512.14689.
- [Cao2025] Cao, Z., Nie, B., Zhang, Y., & Gao, Y. (2025). Minimizing Acoustic Noise: Enhancing Quiet Locomotion for Quadruped Robots in Indoor Applications. arXiv:2506.23114.
- [Dong2025] Dong, C., Xu, H., Feng, W., et al. (2025). HAFO: A Force-Adaptive Control Framework for Humanoid Robots in Intense Interaction Environments. arXiv:2511.20275.
- [Zhang2025] Zhang, Y., Yuan, Y., Gurunath, P., et al. (2025). FALCON: Learning Force-Adaptive Humanoid Loco-Manipulation. arXiv:2505.06776.
- [Molnar2025] Molnar, L., Cheng, J., Fadini, G., et al. (2025). Whole-Body Inverse Dynamics MPC for Legged Loco-Manipulation. arXiv:2511.19709.
- [Liu2024] Liu, F., Gu, Z., Cai, Y., et al. (2024). Opt2Skill: Imitating Dynamically-feasible Whole-Body Trajectories for Versatile Humanoid Loco-Manipulation. arXiv:2409.20514.
- [Sombolestan2023] Sombolestan, M. & Nguyen, Q. (2023). Adaptive Force-Based Control of Dynamic Legged Locomotion over Uneven Terrain. *IEEE/RSJ IROS*. arXiv:2307.04030.
- [Murooka2025] Murooka, M., Fukumitsu, K., Hamze, M., et al. (2025). Whole-body Multi-contact Motion Control for Humanoid Robots Based on Distributed Tactile Sensors. arXiv:2505.19580.
- [Chen2026] Chen, X., Xu, X., Ning, Y., Shi, L., Yu, J., Zhang, Y., Qian, S., Xiang, L., Chen, J., Wan, Y., & Zhang, H. (2026). SixthSense: Task-Agnostic Proprioception-Only Whole-Body Wrench Estimation for Humanoids. arXiv.
- [Haddadin2017] Haddadin, S., De Luca, A., & Albu-Schäffer, A. (2017). Robot Collisions: A Survey on Detection, Isolation, and Identification. *IEEE Transactions on Robotics*, 33(6):1292–1312.
- [Manuelli2016] Manuelli, L. & Tedrake, R. (2016). Localizing External Contact Using Proprioceptive Sensors: The Contact Particle Filter. *IEEE/RSJ IROS*.

---

> **Word count**: ~5,500 characters (including references) · **Papers cited**: 16 · **Time span**: 1981–2026

</div>
