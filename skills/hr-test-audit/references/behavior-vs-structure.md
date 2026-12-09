# Test behavior, not structure

Loaded from `hr-test-audit` when checking whether a test guards observable behavior
or freezes internal implementation details.

## Refactor litmus

Move a function to another module, rename a private method or inline a helper
without changing anything a caller can observe. If a test breaks under that
refactor, it tests structure rather than behavior. Behavior is what a caller can
see: a return value, a thrown error, a durable storage key, a message on the wire
or a rendered DOM node.

## External boundary versus internal stub

A boundary is an observable contract consumed across a trust, process, service or
platform interface—such as platform APIs, browser DOM, network transport, external
services or a public wire protocol between services in a monorepo. Asserting on
those outputs tests observable behavior. An internal module or helper you happen
to stub inside one component is not a boundary: asserting on spies over private
wiring freezes structure, and drawing the boundary at whatever existing tests
already mock makes the rule circular.

## Stateful fakes and sink stubs

When a fake holds state (such as an in-memory storage map), assert the resulting
state whenever it captures the full contract, so splitting or batching writes does
not break the test. Asserting on externally observable arguments or payloads sent
across a contract boundary (such as a recorded message's recipient and body) tests
observable behavior; reserve assertions on call count or call order for cases where
count or order is itself the contract.

A stub used solely as a sink to stop a real side effect is fine while no test
asserts on calls to that sink. For work-avoidance invariants ("does not
recalculate", "fires once"), prefer an exposed state signature when available, or
count at the outermost reachable boundary rather than on an internal method, and
name the invariant in the test title.

## Seeded private keys

Writing an internal cache or deduplication key directly into a private field
couples the test to internal field order, separators and arity. Drive the public
path that populates the key, or assert the observable behavior the key gates.

## Silent dead spies

A spy attached to a function that production code no longer calls records zero
calls, so a negative assertion (`not.toHaveBeenCalled`) keeps passing silently.
When moving or removing a function, update every spy on it, and prove negative spy
bounds still observe the live call path—either with a positive control through the
same observation point or, for a negative-only contract such as an offline-only
operation, with a temporary mutation that triggers the forbidden effect and turns
the negative assertion red.
