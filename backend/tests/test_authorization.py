"""Role-based access control and per-customer data scoping."""
import pytest


@pytest.mark.parametrize(
    "path",
    ["/api/customers", "/api/reports/summary", "/api/users", "/api/reports/monthly"],
)
def test_customer_is_blocked_from_staff_endpoints(customer, path):
    assert customer.get(path).status_code == 403


def test_agent_is_blocked_from_admin_endpoints(agent):
    assert agent.get("/api/users").status_code == 403


def test_agent_may_read_customers(agent):
    assert agent.get("/api/customers").status_code == 200


def test_customer_only_sees_own_policies(customer):
    body = customer.get("/api/policies").get_json()
    numbers = [policy["policy_number"] for policy in body["items"]]
    assert numbers == ["POL-TEST-0001"]


def test_customer_cannot_open_another_customers_history(customer):
    # Customer 2 belongs to somebody else.
    assert customer.get("/api/customers/2/history").status_code == 403


def test_customer_can_open_own_history(customer):
    response = customer.get("/api/customers/1/history")
    assert response.status_code == 200
    assert response.get_json()["customer"]["email"] == "cust@test.com"


def test_customer_cannot_create_a_policy(customer):
    response = customer.post(
        "/api/policies",
        json={
            "customer_id": 1,
            "policy_type": "health",
            "premium_amount": 1000,
            "start_date": "2026-01-01",
            "end_date": "2027-01-01",
        },
    )
    assert response.status_code == 403


def test_customer_cannot_review_claims(customer, agent):
    claim = customer.post(
        "/api/claims",
        json={
            "policy_id": 1,
            "claim_amount": 5000,
            "reason": "Hospital admission after an accident at work.",
        },
    ).get_json()["claim"]

    response = customer.post(
        f"/api/claims/{claim['id']}/review",
        json={"status": "approved", "approved_amount": 5000},
    )
    assert response.status_code == 403


def test_only_admin_can_assign_claims(customer, agent, admin):
    claim = customer.post(
        "/api/claims",
        json={
            "policy_id": 1,
            "claim_amount": 4000,
            "reason": "Emergency treatment during a hospital visit.",
        },
    ).get_json()["claim"]

    assert agent.post(f"/api/claims/{claim['id']}/assign", json={"assigned_to_id": 2}).status_code == 403
    assert admin.post(f"/api/claims/{claim['id']}/assign", json={"assigned_to_id": 2}).status_code == 200


def test_admin_cannot_demote_or_deactivate_self(admin):
    assert admin.put("/api/users/1", json={"role": "agent"}).status_code == 400
    assert admin.delete("/api/users/1").status_code == 400


def test_customer_cannot_upload_for_another_customer(customer):
    from io import BytesIO

    response = customer.post(
        "/api/documents",
        data={
            "customer_id": "2",
            "doc_type": "identity",
            "file": (BytesIO(b"%PDF-1.4 test"), "id.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert response.status_code == 403
