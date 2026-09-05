# File Naming Conventions

## Pattern

Post filenames follow this strict format:

```
<Prefix>_<Description>.md
```

- **Prefix**: Indicates post type (see below)
- **Description**: Short English description of the content
- **Separator**: Underscore (`_`), not hyphens or spaces
- **No Chinese characters** in filenames

## Valid Prefixes

| Prefix | Post Type | Example |
|--------|-----------|---------|
| `Note_` | Study notes, paper reading notes, theory | `Note_learn_rl.md` |
| `Exp_` | Experiment logs, project reproduction | `Exp_ros2_setup.md` |
| `Tool_` | Tool usage guides, tips | `Tool_create_blog.md` |
| `Bug_` | Bug fixes and summaries | `Bug_cuda_oom.md` |

## Existing Post Filenames

Everything currently in `source/_posts/`:

| File | Pattern Check |
|------|---------------|
| `Bug_mac_network_dns_fix.md` | Correct |
| `Note_bfm_survey.md` | Correct |
| `Note_forcectrl4wbc.md` | Correct |
| `Note_learn_rl.md` | Correct |
| `Note_retarget_survey.md` | Correct |
| `Tool_agent_paper_research.md` | Correct |
| `Tool_create_blog.md` | Correct |
| `Tool_mac_dev_toolchain.md` | Correct |
| `Tool_uv_python_env.md` | Correct |
| `Introduce_of_blog.md` | No prefix. Predates the convention — leave it; renaming changes a published URL. |
| `demo.md` | Not a post. `hide: true` template kept as a reference. |

No post uses the `Exp_` prefix yet.

## Rules

1. Prefix must match the first-level tag in front matter (e.g., `Note_` prefix → `Note` tag)
2. Description uses English words, PascalCase or snake_case
3. No spaces, no hyphens, no Chinese characters
4. Keep description concise (2-5 words)
5. The description should hint at the content, not repeat the prefix

## Examples of Good Filenames

- `Note_transformer_architecture.md`
- `Exp_gazebo_simulation.md`
- `Tool_docker_basics.md`
- `Bug_tf_error_fix.md`
- `Note_force_estimation_survey.md`
