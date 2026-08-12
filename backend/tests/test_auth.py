"""Authentication, registration and token handling."""


def test_health(client):
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.get_json()["status"] == "ok"


def test_login_returns_tokens_and_user(client):
    response = client.post(
        "/api/auth/login", json={"email": "admin@test.com", "password": "Admin@123"}
    )
    body = response.get_json()
    assert response.status_code == 200
    assert body["access_token"] and body["refresh_token"]
    assert body["user"]["role"] == "admin"
    assert "password" not in body["user"] and "password_hash" not in body["user"]


def test_login_rejects_wrong_password(client):
    response = client.post(
        "/api/auth/login", json={"email": "admin@test.com", "password": "nope"}
    )
    assert response.status_code == 401


def test_register_creates_customer_profile(client):
    response = client.post(
        "/api/auth/register",
        json={
            "name": "New Person",
            "email": "New.Person@Example.com",
            "password": "Secret@123",
            "phone": "9812345678",
            "city": "Pune",
        },
    )
    body = response.get_json()
    assert response.status_code == 201
    assert body["user"]["role"] == "customer"
    # The email is normalised and a customer record is linked to the login.
    assert body["user"]["email"] == "new.person@example.com"
    assert body["user"]["customer_id"] is not None


def test_register_rejects_duplicate_email(client):
    payload = {
        "name": "Duplicate",
        "email": "cust@test.com",
        "password": "Secret@123",
        "phone": "9812345670",
    }
    assert client.post("/api/auth/register", json=payload).status_code == 409


def test_register_validates_input(client):
    response = client.post(
        "/api/auth/register", json={"name": "X", "email": "bad", "password": "short"}
    )
    assert response.status_code == 422
    assert "fields" in response.get_json()


def test_protected_route_requires_token(client):
    assert client.get("/api/customers").status_code == 401


def test_invalid_token_is_rejected(client):
    response = client.get(
        "/api/customers", headers={"Authorization": "Bearer not-a-real-token"}
    )
    assert response.status_code in (401, 422)


def test_me_returns_current_user(admin):
    response = admin.get("/api/auth/me")
    assert response.status_code == 200
    assert response.get_json()["user"]["email"] == "admin@test.com"


def test_change_password_requires_current_password(customer):
    response = customer.post(
        "/api/auth/change-password",
        json={"current_password": "wrong", "new_password": "Brand@New1"},
    )
    assert response.status_code == 401


def test_change_password_succeeds(client, customer):
    response = customer.post(
        "/api/auth/change-password",
        json={"current_password": "Cust@1234", "new_password": "Brand@New1"},
    )
    assert response.status_code == 200
    # The old password no longer works, the new one does.
    assert (
        client.post(
            "/api/auth/login", json={"email": "cust@test.com", "password": "Cust@1234"}
        ).status_code
        == 401
    )
    assert (
        client.post(
            "/api/auth/login", json={"email": "cust@test.com", "password": "Brand@New1"}
        ).status_code
        == 200
    )


def test_deactivated_user_cannot_log_in(client, admin):
    created = admin.post(
        "/api/users",
        json={
            "name": "Temp Agent",
            "email": "temp@test.com",
            "password": "Temp@1234",
            "role": "agent",
        },
    ).get_json()

    admin.delete(f"/api/users/{created['user']['id']}")
    response = client.post(
        "/api/auth/login", json={"email": "temp@test.com", "password": "Temp@1234"}
    )
    assert response.status_code == 403
