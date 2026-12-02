
import React, { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
const API = (
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "");

export default function AuthPage({ onLogin, onBackHome }) {
    const [showPassword, setShowPassword] = useState(false);
    const [isLogin, setIsLogin] = useState(true);
    const [form, setForm] = useState({
        name: "",
        email: "",
        password: "",
    });
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setForm({ ...form, [e.target.name]: e.target.value });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");
        setSuccess("");

        if (!isLogin && !form.name.trim()) {
            setError("Please enter your full name.");
            return;
        }

        setLoading(true);

        try {
            const endpoint = isLogin ? "/api/auth/login" : "/api/auth/register";

            const payload = isLogin
                ? {
                    email: form.email,
                    password: form.password,
                }
                : {
                    name: form.name.trim(),
                    email: form.email,
                    password: form.password,
                };

            const response = await fetch(`${API}${endpoint}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    typeof data.detail === "string"
                        ? data.detail
                        : "Something went wrong. Please check your details."
                );
            }

            if (!isLogin) {
                setSuccess("Account created successfully! Please sign in.");
                setIsLogin(true);
                setForm({ name: "", email: form.email, password: "" });
                return;
            }

            localStorage.setItem("cognicode_token", data.access_token);
            localStorage.setItem("cognicode_user", JSON.stringify(data.user));

            onLogin?.(data.user);
        } catch (err) {
            setError(err.message || "Unable to connect to the server.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page">
            <div className="auth-card">
                <button
                    type="button"
                    className="back-home-btn"
                    onClick={() => onBackHome?.()}
                >
                    ← Back to Home
                </button>
                <div className="auth-brand">
                    <div className="auth-logo">C</div>
                    <h1>Cognicode</h1>
                    <p>Learn Smarter. Code Better.</p>
                </div>

                <div className="auth-heading">
                    <h2>{isLogin ? "Welcome back" : "Create your account"}</h2>
                    <p>
                        {isLogin
                            ? "Sign in to continue your coding journey."
                            : "Join Cognicode and start learning smarter."}
                    </p>
                </div>

                <div className="auth-switch">
                    <button
                        type="button"
                        className={isLogin ? "active" : ""}
                        onClick={() => {
                            setIsLogin(true);
                            setError("");
                            setSuccess("");
                        }}
                    >
                        Login
                    </button>

                    <button
                        type="button"
                        className={!isLogin ? "active" : ""}
                        onClick={() => {
                            setIsLogin(false);
                            setError("");
                            setSuccess("");
                        }}
                    >
                        Register
                    </button>
                </div>

                <form onSubmit={handleSubmit}>
                    {!isLogin && (
                        <label>
                            Full name
                            <input
                                name="name"
                                value={form.name}
                                onChange={handleChange}
                                placeholder="Enter your full name"
                                required
                            />
                        </label>
                    )}

                    <label>
                        Email address
                        <input
                            type="email"
                            name="email"
                            value={form.email}
                            onChange={handleChange}
                            placeholder="you@example.com"
                            required
                        />
                    </label>

                    <label>
                        Password

                        <div className="password-input-wrapper">
                            <input
                                type={showPassword ? "text" : "password"}
                                name="password"
                                value={form.password}
                                onChange={handleChange}
                                placeholder="Enter your password"
                                minLength={8}
                                required
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                            </button>
                        </div>
                    </label>

                    {error && (
                        <p role="alert" style={{ color: "#f87171", fontSize: 13 }}>
                            {error}
                        </p>
                    )}

                    {success && (
                        <p role="status" style={{ color: "#4ade80", fontSize: 13 }}>
                            {success}
                        </p>
                    )}

                    <button className="auth-submit" type="submit" disabled={loading}>
                        {loading
                            ? "Please wait..."
                            : isLogin
                                ? "Sign in"
                                : "Create account"}
                    </button>
                </form>

                <div className="auth-divider">
                    <span>OR CONTINUE WITH</span>
                </div>

                <button
                    className="google-button"
                    type="button"
                    onClick={() =>
                        setError("Google sign-in has not been configured yet.")
                    }
                >
                    <span className="google-g">G</span>
                    Continue with Google
                </button>

                <p className="auth-footer">
                    {isLogin ? "Don't have an account?" : "Already have an account?"}
                    <button
                        type="button"
                        onClick={() => {
                            setIsLogin(!isLogin);
                            setError("");
                            setSuccess("");
                        }}
                    >
                        {isLogin ? " Register" : " Login"}
                    </button>
                </p>
            </div>
        </div>
    );
}
