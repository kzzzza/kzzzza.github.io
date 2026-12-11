---
source: source/tools/studio/index.md
source_hash: d39095edffa396f8474bfe96e7c6edd69b29a1a3d8feab3980ae49d474d8de23
title: RobotVis Studio
lang: en
translator: hand-edited
reviewed: true
---

The layouts below apply to `.npz` motion files for the built-in **Unitree G1 (29 DoF, 30 rigid bodies)** with **Z up**. The editor also supports its own exported RobotVis pose and universal sequence NPZ files. Below, `T` is the number of frames and must be at least 1. Every layout requires an `fps` field containing a positive frame rate (a scalar or `[1]`, at most 1000).

## Root pose and joint angles (AMASS selected)

Retarget AMASS motions to G1 before exporting the following fields.

| Field | Shape | Meaning |
| --- | --- | --- |
| `root_pos` | `[T, 3]` | Root position in world coordinates, ordered X, Y, Z |
| `root_quat` | `[T, 4]` | Root rotation quaternion, ordered **X, Y, Z, W** |
| `dof_pos` | `[T, 29]` | The 29 joint angles in radians; columns follow `joint_names` |
| `joint_names` | `[29]` | The 29 G1 joint names; must match the built-in model without duplicates |

## Rigid-body world-space motion (WXYZ / XYZW)

| Field | Shape | Meaning |
| --- | --- | --- |
| `body_pos_w` | `[T, 30, 3]` | World positions of the 30 rigid bodies |
| `body_quat_w` | `[T, 30, 4]` | World rotation quaternions, ordered **W, X, Y, Z** |
| `body_quat_xyzw` | `[T, 30, 4]` | Alternative quaternion layout, ordered **X, Y, Z, W**; can replace `body_quat_w` |
| `body_names` | `[30]`, optional | Body names; when provided, must match the built-in G1 model without duplicates |

If `body_names` is omitted, bodies must follow the built-in model's order. When both quaternion fields are present, the tool reads `body_quat_xyzw`.

## Storage requirements

All time-series arrays must have matching frame counts, with no NaN or Inf values. Numeric arrays support little-endian `float32`, `float64`, `int32` and `int64`; name arrays use NumPy Unicode (`<U…`). NPY versions 1–3 are supported, with arrays stored in C order.

Convert other motion formats to one of these NPZ layouts first.
