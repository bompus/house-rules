# Splitting Vue components and composables

Loaded from `hr-maintainability-review` when assessing whether a Vue component or
composable is split along the right seam.

Split Vue components and composables at responsibility boundaries rather than by
file length alone. A line ceiling signals when a split is due, not where to cut.
A responsibility is behavior that changes together or enforces one rule, such as a
request with its cancellation, a selection model or a dialog's draft. Sharing a
screen or a data source does not make two things one unit.

- **Composable boundaries:** a composable owns its state, actions and cleanup.
  Return only what consumers use and keep internal refs, request handles and
  helpers private. Do not re-export another composable's internals or regroup them
  under nested objects. A composable named after a screen that returns everything
  is a rename, not a split.
- **Local state and pure helpers:** keep a single toggle or one input's value in
  its component rather than in a composable. Keep formatters and other pure
  calculations as plain functions.
- **Cohesion before extraction:** if a proposed component or composable would need
  most of its caller's refs or callbacks in both directions, the split boundary is
  wrong. Move the coupled state and behavior into one unit first, then extract.
- **Prop relay and injection:** when parent components only relay a child's props
  and events, move the state and DOM handling into the component that renders it.
  Use `provide`/`inject` only for dependencies shared across several descendants
  that no shared store already holds, paired with a typed `InjectionKey`, readonly
  state and explicit actions. When a third-party library defines its own injection
  key and shape, keep the library's shape.
- **No empty wrappers:** merge a wrapper that adds no UI, enforces no rule and
  hides nothing.
- **Reactive props in watchers and composables:** in Vue 3.5+, props destructured
  directly from `defineProps()` in `<script setup>` remain reactive when passed to
  `watch` as a getter (`watch(() => count, ...)`). For a composable, match its
  input contract: pass a getter (`() => count`, or `() => props.count` on earlier
  Vue versions where direct destructuring loses reactivity by default) when the
  composable evaluates getters (for example via `toValue()`), and pass a ref
  (`toRef(() => count)` or `toRef(props, 'count')`) when it expects a ref (for
  example via `unref()`).
