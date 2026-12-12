"""Shared Pydantic contracts for every lane (docs/Nexora_AI_Tech_Stack.md, section 6). Part A.

Only Advait writes here, and a change needs agreement from all three of us,
because the frontend types, the agents and the engine all depend on these
models. The models are added by the shared-schemas pull request; every model is
then imported from this package, for example `from nexora.schemas import RunState`.
"""
