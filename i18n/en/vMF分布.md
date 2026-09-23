---
source: source/_posts/vMF分布.md
source_hash: 08b6f90ac76fbf5743d5c01ba823780a136b28a4200b5b90fbd28d853bc8ebcc
title: vMF Distribution
lang: en
translator: deepseek/deepseek-v4-pro
translated_at: '2026-09-23'
reviewed: false
---

> Read a paper on Zero-Shot (Zero-Shot Adaptation of Behavioral Foundation Models to Unseen Dynamics)
> In it, different latent representations are used for RL tasks and RL dynamics
> Using the dynamics latent h vector as a cluster center, and sampling task latent vectors z around it, one can obtain a clustered distribution of z vectors for different dynamics in task space
> As shown in the figure below
> The latent space here uses a normalized hypersphere, and a vMF distribution is used on the sphere as the sampling distribution for z
> This note is a study note on the vMF distribution
![alt text](/img/image_blog/vmf/image.png)

# From Gaussian Distribution to the vMF Distribution

Directional statistics studies data that lies on the unit sphere—compass readings, the direction of incident light, normalized word vectors, torsion angles of protein backbones, and so on. Such data cannot be modeled directly with an ordinary Gaussian, because the Gaussian is defined over the entire $\mathbb{R}^p$. This article starts from the one-dimensional Gaussian and gradually transitions to the most central distribution in directional statistics: the **von Mises–Fisher (vMF) distribution**.

---

## 01 · One-Dimensional Gaussian Distribution

Let's start from the density function of a one-dimensional Gaussian distribution:

$$
f(x) = \frac{1}{\sqrt{2\pi}\,\sigma}\exp\!\left(-\frac{(x-\mu)^2}{2\sigma^2}\right) \tag{1.1}
$$

Expand the square in the exponent:

$$
-\frac{(x-\mu)^2}{2\sigma^2}
= \frac{\mu}{\sigma^2}x - \frac{x^2}{2\sigma^2} - \frac{\mu^2}{2\sigma^2} \tag{1.2}
$$

The last term is independent of $x$ and can be absorbed into the normalization constant. Thus, the "skeleton" of the Gaussian leaves only two parts: **a linear term in $x$**, and **a quadratic term**.

$$
f(x) \propto \exp\!\left(\frac{\mu}{\sigma^2}x - \frac{x^2}{2\sigma^2}\right) \tag{1.3}
$$

> The linear term $\dfrac{\mu}{\sigma^2}x$ determines the location of the distribution; the quadratic term $-\dfrac{x^2}{2\sigma^2}$ determines its shape. But **on the sphere there is no place for a quadratic term** — this is exactly why the vMF is simpler than the Gaussian.

### One-Dimensional Gaussian (density curve + real-time sampling)

{% widget vmf/guass 560 @ 一维高斯分布 %}
Drag the slider to observe how $\mu$ shifts the curve and $\sigma$ changes its width. The light-colored histogram is obtained by sampling from this distribution in real time, and it always matches the theoretical curve.
{% endwidget %}

---

## 02 · Multivariate Isotropic Gaussian

Replace the scalar $x$ with a $p$-dimensional vector $\mathbf{x}\in\mathbb{R}^p$, and take the covariance to be isotropic $\sigma^2\mathbf{I}$:

$$
\mathcal{N}(\mathbf{x};\boldsymbol{\mu},\sigma^2\mathbf{I})
= (2\pi\sigma^2)^{-p/2}\exp\!\left(-\frac{\|\mathbf{x}-\boldsymbol{\mu}\|^2}{2\sigma^2}\right) \tag{2.1}
$$

Expand the squared Euclidean distance:

$$
\|\mathbf{x}-\boldsymbol{\mu}\|^2 = \|\mathbf{x}\|^2 - 2\,\boldsymbol{\mu}^\top\mathbf{x} + \|\boldsymbol{\mu}\|^2 \tag{2.2}
$$

Substitute back into the exponential part:

$$
-\frac{\|\mathbf{x}-\boldsymbol{\mu}\|^2}{2\sigma^2}
= \underbrace{\frac{\boldsymbol{\mu}^\top\mathbf{x}}{\sigma^2}}_{\text{线性项}}
\;-\; \underbrace{\frac{\|\mathbf{x}\|^2}{2\sigma^2}}_{\text{二次项}}
\;-\; \frac{\|\boldsymbol{\mu}\|^2}{2\sigma^2} \tag{2.3}
$$

Thus the density can be written compactly as:

$$
\mathcal{N}(\mathbf{x}) \propto \exp\!\left(\frac{\boldsymbol{\mu}^\top\mathbf{x}}{\sigma^2} - \frac{\|\mathbf{x}\|^2}{2\sigma^2}\right) \tag{2.4}
$$

### KeyPoint

$\boldsymbol{\mu}^\top\mathbf{x}$ measures the projection length of $\mathbf{x}$ along the mean direction. This term makes the density grow along the direction of $\boldsymbol{\mu}$; while $-\|\mathbf{x}\|^2/(2\sigma^2)$ pulls the probability mass back toward the origin, preventing it from escaping to infinity.

---

## 03 · Normalizing the Distribution onto the Unit Sphere

Now impose the constraint: **all data points lie on the unit sphere**, i.e., $\mathbf{x}\in S^{p-1}$, satisfying $\|\mathbf{x}\|=1$.

Substituting $\|\mathbf{x}\|^2=1$, that quadratic term immediately becomes a constant:

$$
-\frac{\|\mathbf{x}\|^2}{2\sigma^2} = -\frac{1}{2\sigma^2} = \text{常数} \tag{3.1}
$$

The constant can be absorbed into the normalization factor. Thus only the linear term remains:

$$
f(\mathbf{x}) \propto \exp\!\left(\frac{\boldsymbol{\mu}^\top\mathbf{x}}{\sigma^2}\right) \tag{3.2}
$$

Decompose the mean vector into direction and magnitude: $\boldsymbol{\mu}=\|\boldsymbol{\mu}\|\cdot\hat{\boldsymbol{\mu}}$, where $\|\hat{\boldsymbol{\mu}}\|=1$. Then:

$$
\frac{\boldsymbol{\mu}^\top\mathbf{x}}{\sigma^2}
= \frac{\|\boldsymbol{\mu}\|}{\sigma^2}\,\hat{\boldsymbol{\mu}}^\top\mathbf{x}
= \kappa\,\hat{\boldsymbol{\mu}}^\top\mathbf{x} \tag{3.3}
$$

> **Physical meaning of the two parameters**
> $\kappa = \|\boldsymbol{\mu}\|/\sigma^2$ is called the **concentration parameter** — the smaller the variance and the longer the mean, the more the distribution concentrates around $\hat{\boldsymbol{\mu}}$.
> $\hat{\boldsymbol{\mu}}$ is the **mean direction**, lying on the unit sphere.

At this point we have "guessed" the functional form of the vMF:

$$
f(\mathbf{x}) \propto \exp\!\left(\kappa\,\boldsymbol{\mu}^\top\mathbf{x}\right) \tag{3.4}
$$

Only one task remains: **compute the normalization constant**.

---

## 04 · The von Mises–Fisher Distribution

Let $\mathbf{x}\in S^{p-1}\subset\mathbb{R}^p$, mean direction $\boldsymbol{\mu}\in S^{p-1}$, concentration $\kappa\ge 0$:

$$
f(\mathbf{x};\boldsymbol{\mu},\kappa) = C_p(\kappa)\,\exp\!\left(\kappa\,\boldsymbol{\mu}^\top\mathbf{x}\right) \tag{4.1}
$$

The normalization constant is given by the modified Bessel function $I_\nu$:

$$
C_p(\kappa) = \frac{\kappa^{p/2-1}}{(2\pi)^{p/2}\,I_{p/2-1}(\kappa)} \tag{4.2}
$$

### Why this form?

The core is computing this integral. Taking $\boldsymbol{\mu}$ to point at the north pole, then $\boldsymbol{\mu}^\top\mathbf{x}=\cos\theta$:

$$
\int_{S^{p-1}} e^{\kappa\,\boldsymbol{\mu}^\top\mathbf{x}}\,d\sigma(\mathbf{x})
= \Omega_{p-1}\int_0^\pi e^{\kappa\cos\theta}\sin^{p-2}\theta\,d\theta \tag{4.3}
$$

where $\Omega_{p-1}=2\pi^{p/2}/\Gamma(p/2)$ is the total surface area of the unit sphere. This integral has a closed-form solution:

$$
\int_{S^{p-1}} e^{\kappa\,\boldsymbol{\mu}^\top\mathbf{x}}\,d\sigma(\mathbf{x})
= (2\pi)^{p/2}\,\kappa^{1-p/2}\,I_{p/2-1}(\kappa) \tag{4.4}
$$

Taking the reciprocal gives $C_p(\kappa)$. $\blacksquare$

### The most common special case: $p=3$

The 3-dimensional sphere $S^2$ is the most common scenario in visualization and engineering. Using the elementary expressions for half-integer-order Bessel functions:

$$
I_{1/2}(\kappa) = \sqrt{\frac{2}{\pi\kappa}}\,\sinh\kappa \tag{4.5}
$$

Substituting into $p=3$:

$$
C_3(\kappa)
= \frac{\kappa^{1/2}}{(2\pi)^{3/2}\,I_{1/2}(\kappa)}
= \frac{\kappa}{4\pi\sinh\kappa} \tag{4.6}
$$

Thus the vMF density on the 3-dimensional sphere is very clean:

$$
f(\mathbf{x};\boldsymbol{\mu},\kappa)
= \frac{\kappa}{4\pi\sinh\kappa}\,\exp\!\left(\kappa\,\boldsymbol{\mu}^\top\mathbf{x}\right),
\quad \mathbf{x}\in S^2 \tag{4.7}
$$

> **Limiting behavior**
> As $\kappa\to 0$, $\sinh\kappa\approx\kappa$, so $C_3\to 1/(4\pi)$ — exactly the **uniform distribution** on the sphere.
> As $\kappa\to\infty$, the density collapses to a **Dirac $\delta$ function** located at $\boldsymbol{\mu}$.

### The vMF distribution on $S^2$

{% widget vmf/vmf 760 @ S² 上的 vMF 分布 %}
Particles on the sphere below follow $\mathrm{vMF}(\boldsymbol{\mu},\kappa)$. Drag the sphere to rotate the view; increase $\kappa$ to observe how the particles converge from a uniform spread into a spherical cap; change $\theta_\mu,\phi_\mu$ to observe how the entire cap migrates.
{% endwidget %}

## 05 · Projecting a Normal Distribution onto the Sphere

We now know the definitions of the Gaussian and vMF distributions. So **how exactly are they connected?**

The answer: **normalize Gaussian samples to unit length**. Let $\mathbf{y}\sim\mathcal{N}(\boldsymbol{\mu},\sigma^2\mathbf{I})$ be a Gaussian vector in $\mathbb{R}^p$, and set

$$
\mathbf{x} = \frac{\mathbf{y}}{\|\mathbf{y}\|} \in S^{p-1} \tag{5.1}
$$

Then the distribution followed by $\mathbf{x}$ is called the **projected normal distribution**, whose density is:

$$
f(\mathbf{x};\boldsymbol{\mu},\sigma^2) \propto
\int_0^\infty r^{p-1}\exp\!\left(-\frac{\|r\mathbf{x}-\boldsymbol{\mu}\|^2}{2\sigma^2}\right)dr \tag{5.2}
$$

Expanding the norm, the dependence on $r$ becomes clear:

$$
\|r\mathbf{x}-\boldsymbol{\mu}\|^2 = r^2 - 2r(\boldsymbol{\mu}^\top\mathbf{x}) + \|\boldsymbol{\mu}\|^2 \tag{5.3}
$$

In the **isotropic** case (covariance $\sigma^2\mathbf{I}$), after integrating over $r$, all parts involving $\mathbf{x}$ reduce to just $\exp\!\left(\|\boldsymbol{\mu}\|\,\hat{\boldsymbol{\mu}}^\top\mathbf{x}/\sigma^2\right)$. Thus:

$$
f(\mathbf{x};\boldsymbol{\mu},\sigma^2) = f_{\mathrm{vMF}}(\mathbf{x};\hat{\boldsymbol{\mu}},\kappa),
\qquad \kappa = \frac{\|\boldsymbol{\mu}\|}{\sigma^2} \tag{5.4}
$$

> **Core conclusion**
> Radially normalizing an **isotropic Gaussian** yields **exactly** the vMF distribution. Conversely, vMF can also be viewed as "an isotropic Gaussian defined on the sphere." Two seemingly unrelated distributions differ only by a single normalization.

### Geometric intuition

Imagine a Gaussian cloud in $\mathbb{R}^3$ centered at $\boldsymbol{\mu}$. Now slide each point along the ray from the origin onto the unit sphere — **direction unchanged, only the radius changes**. The cloud originally scattered in space gets "smeared" onto the sphere, forming a concentrated spot in the direction of $\boldsymbol{\mu}$.

The thinner the cloud (smaller $\sigma$) and the farther the center is from the origin (larger $\|\boldsymbol{\mu}\|$), the more compact the spot — this is exactly what $\kappa=\|\boldsymbol{\mu}\|/\sigma^2$ means.

### Continuous transition from Gaussian to vMF

{% widget vmf/guass2vmf 760 @ 高斯 → vMF 的连续过渡 %}
The initial state ($t=0$) is an isotropic Gaussian cloud in $\mathbb{R}^3$, shown in amber; drag the transition slider or enable autoplay, and the particles slide radially onto the sphere ($t=1$), with the color gradually turning cyan — that is the vMF distribution.

Drag the $\sigma$ slider to change the Gaussian's spread, thereby changing the final vMF's $\kappa$. Observe: the smaller $\sigma$ is, the more concentrated the final spot on the sphere.
{% endwidget %}

---

## 06 · Sampling: Wood's Algorithm

To generate points on the sphere following a vMF distribution, the key is to exploit **rotational invariance**: first sample along the $z$ axis, then rotate the result to $\boldsymbol{\mu}$.

### Step 1: Sample the polar angle cosine $\omega=\cos\theta$

On $S^2$, the marginal density of $\omega$ is proportional to $e^{\kappa\omega}$ (the $\sin\theta$ factor in the area element cancels out exactly when $p=3$). The cumulative distribution function is:

$$
F(\omega) = \frac{e^{\kappa\omega}-e^{-\kappa}}{e^{\kappa}-e^{-\kappa}} \tag{6.1}
$$

Let $F(\omega)=u$, $u\sim U(0,1)$, and solve for the inverse:

$$
\omega = 1 + \frac{1}{\kappa}\ln\!\left(u+(1-u)e^{-2\kappa}\right) \tag{6.2}
$$

> **Numerical stability**
> When $\kappa$ is large, computing $e^{2\kappa}$ directly will overflow. The expression above rewrites the exponential as $e^{-2\kappa}$, which automatically degenerates to $\omega\approx 1+\ln(u)/\kappa$ when $\kappa\to\infty$, with no overflow throughout.

### Step 2: Sample the azimuth and assemble

Take $\varphi\sim U(0,2\pi)$, let $s=\sqrt{1-\omega^2}$:

$$
\mathbf{x}_0 = (s\cos\varphi,\; s\sin\varphi,\; \omega) \tag{6.3}
$$

### Step 3: Rotate to $\boldsymbol{\mu}$

Construct an orthonormal basis $(\mathbf{e}_1,\mathbf{e}_2,\boldsymbol{\mu})$ with $\boldsymbol{\mu}$ as the third axis, and output:

$$
\mathbf{x} = x_{0,1}\mathbf{e}_1 + x_{0,2}\mathbf{e}_2 + x_{0,3}\boldsymbol{\mu} \tag{6.4}
$$

---

## 07 · Key Properties and Estimation

### Mean Resultant Vector Length

The expectation of the vMF has a very concise form—the direction is simply $\boldsymbol{\mu}$, and the length depends only on $\kappa$:

$$
\mathbb{E}[\mathbf{x}] = A_p(\kappa)\,\boldsymbol{\mu},
\qquad
A_p(\kappa) = \frac{I_{p/2}(\kappa)}{I_{p/2-1}(\kappa)} \tag{7.1}
$$

When $p=3$, it reduces to the Langevin function form you may have seen before:

$$
A_3(\kappa) = \coth\kappa - \frac{1}{\kappa} \tag{7.2}
$$

It grows monotonically from $0$ to $1$: at $\kappa=0$ the direction is completely random, and at $\kappa\to\infty$ all points point toward $\boldsymbol{\mu}$.

### Parameter Summary

| Parameter | Value | Meaning |
|---|---|---|
| $\boldsymbol{\mu}$ | $S^{p-1}$ | mean direction, unit vector |
| $\kappa$ | $[0,\infty)$ | concentration; larger means more concentrated |
| $\kappa=0$ | — | uniform distribution on the sphere |
| $\kappa\to\infty$ | — | degenerates to the point $\boldsymbol{\mu}$ |
| $p=2$ | — | circular vM distribution, $C_2=1/(2\pi I_0(\kappa))$ |
| $p=3$ | — | $C_3=\kappa/(4\pi\sinh\kappa)$ |

### Maximum Likelihood Estimation

Given samples $\{\mathbf{x}_1,\dots,\mathbf{x}_n\}$, the log-likelihood is:

$$
\ell(\boldsymbol{\mu},\kappa)
= n\ln C_p(\kappa) + \kappa\,\boldsymbol{\mu}^\top\!\left(\sum_{i=1}^n\mathbf{x}_i\right) \tag{7.3}
$$

Differentiating with respect to $\boldsymbol{\mu}$ immediately yields: $\hat{\boldsymbol{\mu}}$ **is the direction of the sample resultant vector**, i.e.

$$
\hat{\boldsymbol{\mu}} = \frac{\sum_i \mathbf{x}_i}{\left\|\sum_i \mathbf{x}_i\right\|} \tag{7.4}
$$

And $\kappa$ is implicitly determined by the equation $A_p(\hat{\kappa})=\|\sum\mathbf{x}_i\|/n$—there is no closed-form solution, so numerical solving is required (Newton's method typically converges within a few iterations).

---

## 08 · Summary

$$
\begin{aligned}
&\text{各向同性高斯}\;\mathcal{N}(\mathbf{x};\boldsymbol{\mu},\sigma^2\mathbf{I})\\
&\quad\to\;\text{展开指数}\\
&\quad\to\;\text{施加约束}\;\|\mathbf{x}\|=1\\
&\quad\to\;\text{二次项变成常数}\\
&\quad\to\;\text{只剩}\;\exp(\kappa\,\boldsymbol{\mu}^\top\mathbf{x})\\
&\quad\to\;\text{补上球面归一化常数}\\
&\quad\to\;\textbf{vMF 分布}
\end{aligned}
$$

**The isotropic Gaussian (projected normal) on the sphere and the vMF are equivalent**. Because for points on the sphere, $\|\mathbf{x}\|^2=1$ in the Gaussian density is a constant; the quadratic form $\mathbf{x}^\top\Sigma^{-1}\mathbf{x}$ of the projected normal also degenerates to a constant when $\Sigma=\sigma^2\mathbf{I}$. The two give exactly the same distribution family.

This also explains why the vMF is the undisputed "Gaussian" of directional statistics: it is simple, unimodal, has a conjugate prior, has efficient sampling algorithms, and at the two extremes of $\kappa$ it covers the uniform distribution and a deterministic direction, respectively.
