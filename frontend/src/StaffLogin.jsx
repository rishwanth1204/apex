import { useState } from "react";
import * as api from "./api";

export default function StaffLogin({ onLogin }) {
    const [mode, setMode] = useState("login"); // "login" | "register"
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError(""); setLoading(true);
        try {
            const res = mode === "login"
                ? await api.login(email, password)
                : await api.registerStaff(name, email, password);

            localStorage.setItem("apex_token", res.token);
            const me = await api.getMe();
            if (me.role !== 'staff') {
                localStorage.removeItem("apex_token");
                throw new Error("Unauthorized. Student accounts cannot access the staff portal.");
            }
            onLogin(me);
        } catch (err) {
            setError(err.message || "Authentication failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={s.layout}>
            <div style={s.card}>
                <h2 style={{ margin: '0 0 10px', color: '#fff', fontSize: '24px' }}>
                    {mode === "login" ? "Staff Login" : "Staff Registration"}
                </h2>
                <p style={{ margin: '0 0 24px', color: '#888', fontSize: '14px' }}>
                    {mode === "login" ? "Access the APEX Staff Portal" : "Create a new staff account"}
                </p>

                {error && <div style={s.error}>{error}</div>}

                <form onSubmit={handleSubmit} style={s.form}>
                    {mode === "register" && (
                        <input
                            style={s.input}
                            type="text"
                            placeholder="Full Name"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            required
                        />
                    )}
                    <input
                        style={s.input}
                        type="email"
                        placeholder="Staff Email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        required
                    />
                    <input
                        style={s.input}
                        type="password"
                        placeholder="Password"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        required
                    />
                    <button type="submit" disabled={loading} style={s.btn}>
                        {loading
                            ? "Authenticating..."
                            : mode === "login" ? "Login to Portal" : "Create Staff Account"
                        }
                    </button>
                </form>

                <p style={{ marginTop: '20px', fontSize: '13px', textAlign: 'center', color: '#888' }}>
                    {mode === "login" ? "Don't have a staff account? " : "Already have a staff account? "}
                    <span
                        onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(""); }}
                        style={{ color: '#7c3aed', cursor: 'pointer', fontWeight: 'bold' }}
                    >
                        {mode === "login" ? "Register" : "Sign In"}
                    </span>
                </p>

                <p style={{ marginTop: '20px', fontSize: '12px', textAlign: 'center' }}>
                    <a href="/" style={{ color: '#7c3aed' }}>← Back to Student Portal</a>
                </p>
            </div>
        </div>
    );
}

const s = {
    layout: { display: 'flex', minHeight: '100vh', background: '#000', color: '#E8E8E8', fontFamily: "'Inter', sans-serif", alignItems: 'center', justifyContent: 'center' },
    card: { background: '#111', border: '1px solid rgba(255,255,255,0.1)', padding: '40px', borderRadius: '16px', width: '360px', boxShadow: '0 4px 40px rgba(0,0,0,0.5)' },
    form: { display: 'flex', flexDirection: 'column', gap: '14px' },
    input: { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '12px', borderRadius: '8px', fontSize: '14px', outline: 'none' },
    btn: { background: '#7c3aed', color: '#fff', border: 'none', padding: '12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold', marginTop: '10px' },
    error: { background: '#2a0a0a', color: '#FF6B6B', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255,80,80,0.3)', marginBottom: '16px', fontSize: '13px' }
};
