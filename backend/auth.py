import datetime
from functools import wraps

import jwt
from flask import Blueprint, jsonify, request, current_app, g

from models import db, User, Report

auth_bp = Blueprint("auth", __name__)


# ==========================
# JWT AUTH DECORATOR
# ==========================
def auth_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):

        auth_header = request.headers.get("Authorization")

        if not auth_header:
            return jsonify({"error": "Authorization header missing"}), 401

        parts = auth_header.split()

        if len(parts) != 2 or parts[0] != "Bearer":
            return jsonify({"error": "Invalid Authorization header"}), 401

        token = parts[1]

        try:
            payload = jwt.decode(
                token,
                current_app.config["SECRET_KEY"],
                algorithms=["HS256"]
            )

            g.user_id = int(payload["sub"])

        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Token expired"}), 401

        except Exception as e:
            print("JWT ERROR:", repr(e))
            return jsonify({"error": str(e)}), 401

        return f(*args, **kwargs)

    return decorated


# ==========================
# REGISTER
# ==========================
@auth_bp.route("/register", methods=["POST"])
def register():

    data = request.get_json()

    if not data:
        return jsonify({"error": "Invalid request"}), 400

    name = data.get("name", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not name or not email or not password:
        return jsonify({
            "error": "Name, email and password are required"
        }), 400

    existing = User.query.filter_by(email=email).first()

    if existing:
        return jsonify({
            "error": "Email already exists"
        }), 409

    user = User(
        name=name,
        email=email
    )

    user.set_password(password)

    db.session.add(user)
    db.session.commit()

    return jsonify({
        "message": "Registration successful"
    }), 201


# ==========================
# LOGIN
# ==========================
@auth_bp.route("/login", methods=["POST"])
def login():

    data = request.get_json()

    if not data:
        return jsonify({"error": "Invalid request"}), 400

    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    user = User.query.filter_by(email=email).first()

    if not user:
        return jsonify({
            "error": "Invalid email or password"
        }), 401

    if not user.check_password(password):
        return jsonify({
            "error": "Invalid email or password"
        }), 401

    token = jwt.encode(
    {
        "sub": str(user.id),   # <-- convert to string
        "exp": datetime.datetime.utcnow()
        + datetime.timedelta(hours=8)
    },
    current_app.config["SECRET_KEY"],
    algorithm="HS256"
)
    

    return jsonify({
        "message": "Login successful",
        "token": token,
        "user": user.to_dict()
    })


# ==========================
# CURRENT USER
# ==========================
@auth_bp.route("/me", methods=["GET"])
@auth_required
def me():

    user = User.query.get(g.user_id)

    if not user:
        return jsonify({
            "error": "User not found"
        }), 404

    return jsonify(user.to_dict())


# ==========================
# SAVE REPORT
# ==========================
@auth_bp.route("/save-report", methods=["POST"])
@auth_required
def save_report():

    data = request.get_json()

    if not data:
        return jsonify({"error": "Invalid request"}), 400

    report = Report(
        user_id=g.user_id,
        title=data.get("title", "Personality Report"),
        data=data.get("data")
    )

    db.session.add(report)
    db.session.commit()

    return jsonify({
        "message": "Report saved successfully",
        "report_id": report.id
    }), 201


# ==========================
# GET ALL REPORTS
# ==========================
@auth_bp.route("/reports", methods=["GET"])
@auth_required
def reports():

    reports = Report.query.filter_by(
        user_id=g.user_id
    ).order_by(
        Report.created_at.desc()
    ).all()

    return jsonify({
        "reports": [
            report.to_dict()
            for report in reports
        ]
    })


# ==========================
# DELETE REPORT
# ==========================
@auth_bp.route("/reports/<int:report_id>", methods=["DELETE"])
@auth_required
def delete_report(report_id):

    report = Report.query.filter_by(
        id=report_id,
        user_id=g.user_id
    ).first()

    if not report:
        return jsonify({
            "error": "Report not found"
        }), 404

    db.session.delete(report)
    db.session.commit()

    return jsonify({
        "message": "Report deleted successfully"
    })


# ==========================
# VERIFY TOKEN
# ==========================
@auth_bp.route("/verify", methods=["GET"])
@auth_required
def verify():

    return jsonify({
        "authenticated": True,
        "user_id": g.user_id
    })