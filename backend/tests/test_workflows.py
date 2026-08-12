"""Business rules: policy lifecycle, claim workflow, premium settlement."""
from io import BytesIO


# ------------------------------------------------------------------ policies


def test_create_policy_generates_premium_schedule(agent):
    response = agent.post(
        "/api/policies",
        json={
            "customer_id": 1,
            "policy_type": "life",
            "premium_amount": 24000,
            "sum_assured": 1000000,
            "start_date": "2026-01-01",
            "end_date": "2027-01-01",
            "generate_schedule": True,
            "installments": 12,
        },
    )
    assert response.status_code == 201
    policy = response.get_json()["policy"]
    assert policy["policy_number"].startswith("POL-")

    schedule = agent.get(f"/api/payments?policy_id={policy['id']}").get_json()
    assert schedule["meta"]["total"] == 12


def test_policy_rejects_end_date_before_start(agent):
    response = agent.post(
        "/api/policies",
        json={
            "customer_id": 1,
            "policy_type": "home",
            "premium_amount": 5000,
            "start_date": "2027-01-01",
            "end_date": "2026-01-01",
        },
    )
    assert response.status_code == 422


def test_renew_extends_the_term(agent):
    response = agent.post("/api/policies/1/renew", json={"end_date": "2030-01-01"})
    assert response.status_code == 200
    assert response.get_json()["policy"]["end_date"] == "2030-01-01"


def test_renew_rejects_an_earlier_end_date(agent):
    assert agent.post("/api/policies/1/renew", json={"end_date": "2020-01-01"}).status_code == 422


def test_cancel_policy_blocked_while_a_claim_is_open(customer, agent):
    customer.post(
        "/api/claims",
        json={
            "policy_id": 1,
            "claim_amount": 2000,
            "reason": "Routine hospitalisation claim pending review.",
        },
    )
    response = agent.post("/api/policies/1/cancel")
    assert response.status_code == 409


def test_cancel_policy_removes_unpaid_instalments(agent):
    assert agent.post("/api/policies/1/cancel").status_code == 200
    remaining = agent.get("/api/payments?policy_id=1").get_json()
    assert remaining["meta"]["total"] == 0


def test_policy_pdf_is_generated(agent):
    response = agent.get("/api/policies/1/document")
    assert response.status_code == 200
    assert response.data[:4] == b"%PDF"


def test_expiring_endpoint_reports_the_window(agent):
    body = agent.get("/api/policies/expiring?days=30").get_json()
    assert body["window_days"] == 30
    assert "items" in body


# -------------------------------------------------------------------- claims


def test_claim_cannot_exceed_sum_assured(customer):
    response = customer.post(
        "/api/claims",
        json={
            "policy_id": 1,
            "claim_amount": 9_999_999,
            "reason": "Claim deliberately larger than the cover amount.",
        },
    )
    assert response.status_code == 422


def test_claim_reason_must_be_descriptive(customer):
    response = customer.post(
        "/api/claims", json={"policy_id": 1, "claim_amount": 100, "reason": "short"}
    )
    assert response.status_code == 422


def test_customer_cannot_claim_on_someone_elses_policy(customer):
    response = customer.post(
        "/api/claims",
        json={
            "policy_id": 2,
            "claim_amount": 1000,
            "reason": "Attempting to claim against another customer's policy.",
        },
    )
    assert response.status_code == 403


def test_full_claim_workflow(customer, agent):
    filed = customer.post(
        "/api/claims",
        json={
            "policy_id": 1,
            "claim_amount": 20000,
            "reason": "Inpatient treatment with supporting hospital bills.",
        },
    )
    assert filed.status_code == 201
    claim = filed.get_json()["claim"]
    assert claim["status"] == "submitted"

    moved = agent.post(
        f"/api/claims/{claim['id']}/review",
        json={"status": "under_review", "review_notes": "Checking documents."},
    )
    assert moved.get_json()["claim"]["status"] == "under_review"

    approved = agent.post(
        f"/api/claims/{claim['id']}/review",
        json={
            "status": "approved",
            "approved_amount": 18000,
            "review_notes": "Approved after verification.",
        },
    )
    body = approved.get_json()["claim"]
    assert body["status"] == "approved"
    assert float(body["approved_amount"]) == 18000
    assert body["reviewed_by_name"] == "Agent"


def test_approved_amount_cannot_exceed_the_claim(customer, agent):
    claim = customer.post(
        "/api/claims",
        json={
            "policy_id": 1,
            "claim_amount": 5000,
            "reason": "Claim for a minor procedure with bills attached.",
        },
    ).get_json()["claim"]

    response = agent.post(
        f"/api/claims/{claim['id']}/review",
        json={"status": "approved", "approved_amount": 50000},
    )
    assert response.status_code == 422


def test_rejection_requires_a_reason(customer, agent):
    claim = customer.post(
        "/api/claims",
        json={
            "policy_id": 1,
            "claim_amount": 3000,
            "reason": "Claim that will be rejected without notes.",
        },
    ).get_json()["claim"]

    assert (
        agent.post(f"/api/claims/{claim['id']}/review", json={"status": "rejected"}).status_code
        == 422
    )


def test_settled_claim_cannot_be_reopened(customer, agent):
    claim = customer.post(
        "/api/claims",
        json={
            "policy_id": 1,
            "claim_amount": 3000,
            "reason": "Claim to be settled and then re-reviewed.",
        },
    ).get_json()["claim"]

    agent.post(
        f"/api/claims/{claim['id']}/review",
        json={"status": "rejected", "review_notes": "Outside the policy cover."},
    )
    second = agent.post(
        f"/api/claims/{claim['id']}/review",
        json={"status": "approved", "approved_amount": 100},
    )
    assert second.status_code == 409


# ------------------------------------------------------------------ premiums


def test_settle_premium_marks_it_paid(customer):
    response = customer.post(
        "/api/payments/1/pay", json={"payment_method": "upi", "reference_number": "TXN1"}
    )
    assert response.status_code == 200
    payment = response.get_json()["payment"]
    assert payment["payment_status"] == "paid"
    assert payment["payment_date"] is not None


def test_paying_twice_is_rejected(customer):
    customer.post("/api/payments/1/pay", json={"payment_method": "upi"})
    second = customer.post("/api/payments/1/pay", json={"payment_method": "card"})
    assert second.status_code == 409


def test_paid_instalment_cannot_be_deleted(customer, admin):
    customer.post("/api/payments/1/pay", json={"payment_method": "cash"})
    assert admin.delete("/api/payments/1").status_code == 409


def test_unknown_payment_method_is_rejected(customer):
    response = customer.post("/api/payments/1/pay", json={"payment_method": "bitcoin"})
    assert response.status_code == 422


def test_due_endpoint_summarises_collections(agent):
    body = agent.get("/api/payments/due?days=30").get_json()
    assert {"overdue_count", "overdue_amount", "upcoming_count", "items"} <= set(body)


# ----------------------------------------------------------------- documents


def test_upload_download_and_verify_document(customer, agent):
    uploaded = customer.post(
        "/api/documents",
        data={
            "customer_id": "1",
            "doc_type": "identity",
            "file": (BytesIO(b"%PDF-1.4 identity proof"), "aadhaar.pdf"),
        },
        content_type="multipart/form-data",
    )
    assert uploaded.status_code == 201
    document = uploaded.get_json()["document"]
    assert document["is_verified"] is False

    downloaded = customer.get(f"/api/documents/{document['id']}/download")
    assert downloaded.status_code == 200
    assert downloaded.data.startswith(b"%PDF")

    verified = agent.post(f"/api/documents/{document['id']}/verify", json={"is_verified": True})
    assert verified.get_json()["document"]["is_verified"] is True


def test_executable_uploads_are_rejected(customer):
    response = customer.post(
        "/api/documents",
        data={
            "customer_id": "1",
            "doc_type": "identity",
            "file": (BytesIO(b"MZ\x90\x00"), "malware.exe"),
        },
        content_type="multipart/form-data",
    )
    assert response.status_code == 400


def test_upload_requires_a_file(customer):
    response = customer.post(
        "/api/documents",
        data={"customer_id": "1", "doc_type": "identity"},
        content_type="multipart/form-data",
    )
    assert response.status_code == 400


# ------------------------------------------------------------------- reports


def test_dashboard_payload_shape(admin):
    body = admin.get("/api/reports/dashboard?months=6").get_json()
    assert {"summary", "policies", "claims", "premiums", "customers"} <= set(body)
    assert len(body["premiums"]["series"]) == 6
    assert len(body["customers"]["series"]) == 6
    assert len(body["claims"]["trend"]) == 6


def test_report_months_are_clamped(admin):
    body = admin.get("/api/reports/monthly?months=999").get_json()
    assert len(body["rows"]) == 24


def test_business_report_pdf(admin):
    response = admin.get("/api/reports/export/pdf?months=3")
    assert response.status_code == 200
    assert response.data[:4] == b"%PDF"


def test_customer_self_summary(customer):
    body = customer.get("/api/reports/my-summary").get_json()
    assert body["policies"]["total"] == 1


# --------------------------------------------------------- search & paging


def test_search_and_pagination(agent):
    body = agent.get("/api/customers?search=Bhopal").get_json()
    assert body["meta"]["total"] == 1
    assert body["items"][0]["city"] == "Bhopal"

    paged = agent.get("/api/customers?per_page=1&page=2").get_json()
    assert paged["meta"]["page"] == 2
    assert len(paged["items"]) == 1


def test_page_size_is_capped(agent):
    body = agent.get("/api/customers?per_page=9999").get_json()
    assert body["meta"]["per_page"] == 100


def test_missing_record_returns_404(agent):
    assert agent.get("/api/policies/424242").status_code == 404
