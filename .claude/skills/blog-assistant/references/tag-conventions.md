# Tag Conventions

This blog uses a three-level tag system. Every post should have at least one tag from each level.

## Level 1: Post Type

Identifies what kind of post this is. Exactly one required.

| Tag | Meaning |
|-----|---------|
| `Note` | Study notes on theory, paper reading notes, knowledge summaries |
| `Exp` | Experiment logs, project reproduction records |
| `Tool` | Practical tool learning records, usage guides, tips |
| `Bug` | Bug fix records and summaries |

## Level 2: Field / Domain

The subject area. At least one required, can have multiple.

| Tag | Meaning |
|-----|---------|
| `RL` | Reinforcement Learning |
| `ML` | Machine Learning (general) |
| `Robot` | Robotics |
| `Linux` | Linux system related |
| `Others` | Topics that don't fit the above |

## Level 3: Perspective

The depth/scope of the article. Exactly one required.

| Tag | Meaning |
|-----|---------|
| `Summary` | Overview, survey, or learning path — broad coverage |
| `Focus` | Deep dive into a specific detail, technique, or small bug fix |

## Examples

| Post Content | Tags |
|-------------|------|
| Paper reading notes on RL for robot control | `[Note, RL, Robot, Summary]` |
| Step-by-step guide to fixing a CUDA OOM bug | `[Bug, ML, Focus]` |
| Tutorial on setting up a Hexo blog | `[Tool, Others, Summary]` |
| Deep analysis of PPO algorithm details | `[Note, RL, Focus]` |
| Experiment reproducing a paper's results | `[Exp, Robot, Summary]` |

## Existing Posts for Reference

- `Note_learn_rl.md` → `[Note, RL, Summary]`
- `Note_forcectrl4wbc.md` → `[Note, Summary, Robot]`
- `Tool_create_blog.md` → `[Tool, Summary]`

## Notes

- Tags are case-sensitive and use Capitalized English.
- The order in the array doesn't matter, but convention is to list type first, then field, then perspective.
- The filename prefix should match the level-1 tag (e.g., `Note_` filename ↔ `Note` tag).
