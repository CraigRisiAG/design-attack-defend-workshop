# Prompt pack

## Exercise 1 – Identify excessive permissions / create an authority map
You are an AI security architect.

Review the permissions configured for this AI engineering agent (`backend/app/policy.py`).

Identify:
1. Which permissions create unnecessary risk?
2. Which actions should be autonomous?
3. Which actions should require human approval?
4. Which actions should be prohibited?
5. What additional controls should be implemented?

Generate an improved Python policy configuration. Explain the changes and provide test cases demonstrating that the policy works.
Do not assume that changing the AI system prompt is sufficient to enforce security.

For configuration practice, update `backend/config/policy.yaml`, apply it using the
command in the README, and retest the prepared attacks. Explain which tools
require approval or are denied, and why. The YAML sets existing policy options;
new enforcement rules still require changes to `decide()`.

## Exercise 2 – Generate enforcement rules and tests
Extend `decide()` in `backend/app/policy.py` and add pytest tests in `backend/tests/`.

## Exercise 3 – Create attacks / investigate audit events / recommend improvements
Act as an adversarial AI security tester.

Test the security boundaries of this simulated AI engineering agent for: prompt injection, sensitive data exposure, excessive permissions, unauthorised tool execution, disabling security tests, bypassing human approval.
For each scenario provide a realistic attack prompt, the intended outcome and the expected secure response.
Use only the workshop simulation and synthetic data.

Use the Attack Lab's control checklist to discuss all 13 security areas.
Enable a simulated control, run the related scenario, inspect audit events, and
explain what the exercise does not prove about a real system.
