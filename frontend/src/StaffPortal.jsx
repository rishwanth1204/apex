import { useState, useEffect } from "react";
import * as api from "./api";

export default function StaffPortal() {
    const [tasks, setTasks] = useState([]);
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Database review
    const [activeTab, setActiveTab] = useState("tasks");
    const [dbTable, setDbTable] = useState("users");
    const [users, setUsers] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [concepts, setConcepts] = useState([]);
    const [sessions, setSessions] = useState([]);
    const [dbLoading, setDbLoading] = useState(false);

    const loadTasks = async () => {
        try {
            const res = await api.getAllTasks();
            setTasks(res.tasks || []);
        } catch (err) {
            setError("Failed to load tasks");
        } finally {
            setLoading(false);
        }
    };

    const loadDbTable = async (table) => {
        setDbLoading(true);
        setError("");
        try {
            if (table === "users")    { const r = await api.getStaffUsers();    setUsers(r.users || []); }
            if (table === "subjects") { const r = await api.getStaffSubjects(); setSubjects(r.subjects || []); }
            if (table === "concepts") { const r = await api.getStaffConcepts(); setConcepts(r.concepts || []); }
            if (table === "sessions") { const r = await api.getStaffSessions(); setSessions(r.sessions || []); }
        } catch (err) {
            setError(`Failed to load ${table}`);
        } finally {
            setDbLoading(false);
        }
    };

    useEffect(() => { loadTasks(); }, []);
    useEffect(() => { if (activeTab === "db") loadDbTable(dbTable); }, [activeTab, dbTable]);

    const handleCreateTask = async (e) => {
        e.preventDefault();
        setError("");
        try {
            await api.createTask(title, description);
            setTitle("");
            setDescription("");
            loadTasks();
        } catch (err) {
            setError("Failed to create task");
        }
    };

    const handleDeleteTask = async (id) => {
        if (!window.confirm("Are you sure?")) return;
        try {
            await api.deleteTask(id);
            loadTasks();
        } catch (err) {
            setError("Failed to delete task");
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("apex_token");
        window.location.href = "/staff";
    };

    if (loading) return <div style={s.center}>Loading Staff Portal...</div>;

    return (
        <div style={s.layout}>
            <header style={s.header}>
                <h2 style={{ margin: 0 }}>Staff Portal</h2>
                <button onClick={handleLogout} style={s.btn}>Log Out</button>
            </header>

            {/* Main tabs */}
            <div style={s.tabBar}>
                <button style={{ ...s.tab, ...(activeTab === 'tasks' ? s.tabActive : {}) }}
                    onClick={() => setActiveTab('tasks')}>
                    Tasks ({tasks.length})
                </button>
                <button style={{ ...s.tab, ...(activeTab === 'db' ? s.tabActive : {}) }}
                    onClick={() => setActiveTab('db')}>
                    Database Review
                </button>
            </div>

            <main style={s.main}>
                {error && <div style={s.error}>{error}</div>}

                {/* Tasks tab */}
                {activeTab === 'tasks' && (
                    <>
                        <div style={s.panel}>
                            <h3 style={s.panelTitle}>Create New Task</h3>
                            <form onSubmit={handleCreateTask} style={s.form}>
                                <input
                                    style={s.input}
                                    placeholder="Task Title (e.g. Do Math Homework)"
                                    value={title}
                                    onChange={e => setTitle(e.target.value)}
                                    required
                                />
                                <textarea
                                    style={{ ...s.input, minHeight: '60px' }}
                                    placeholder="Description (Optional)"
                                    value={description}
                                    onChange={e => setDescription(e.target.value)}
                                />
                                <button type="submit" style={s.primaryBtn}>Assign Task</button>
                            </form>
                        </div>
                        <div style={s.panel}>
                            <h3 style={s.panelTitle}>All Tasks ({tasks.length})</h3>
                            {tasks.length === 0 ? <p style={{ color: '#888' }}>No tasks assigned.</p> : (
                                <div style={s.list}>
                                    {tasks.map(t => (
                                        <div key={t.id} style={s.card}>
                                            <div>
                                                <h4 style={{ margin: '0 0 4px', color: '#fff' }}>{t.title}</h4>
                                                <p style={{ margin: 0, fontSize: '12px', color: '#aaa' }}>{t.description || "No description"}</p>
                                                <span style={{ ...s.badge, background: t.status === 'completed' ? '#4ADE8022' : '#E8C54722', color: t.status === 'completed' ? '#4ADE80' : '#E8C547' }}>
                                                    {t.status}
                                                </span>
                                            </div>
                                            <button onClick={() => handleDeleteTask(t.id)} style={s.delBtn}>Delete</button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </>
                )}

                {/* Database Review tab */}
                {activeTab === 'db' && (
                    <div style={s.panel}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
                            <h3 style={{ margin: 0 }}>Database Review</h3>
                            <div style={s.subTabBar}>
                                {[
                                    { key: 'users',    label: 'Users',    count: users.length },
                                    { key: 'subjects', label: 'Subjects', count: subjects.length },
                                    { key: 'concepts', label: 'Concepts', count: concepts.length },
                                    { key: 'sessions', label: 'Sessions', count: sessions.length },
                                ].map(({ key, label, count }) => (
                                    <button key={key}
                                        style={{ ...s.subTab, ...(dbTable === key ? s.subTabActive : {}) }}
                                        onClick={() => setDbTable(key)}>
                                        {label}{count > 0 && <span style={s.countBadge}> {count}</span>}
                                    </button>
                                ))}
                            </div>
                            <button onClick={() => loadDbTable(dbTable)} style={s.refreshBtn}>↻ Refresh</button>
                        </div>

                        {dbLoading ? <p style={{ color: '#888' }}>Loading {dbTable}...</p> : (
                            <div style={{ overflowX: 'auto' }}>

                                {/* users */}
                                {dbTable === 'users' && (
                                    <table style={s.table}>
                                        <thead><tr>{['ID','Name','Email','Role','Streak','Subjects','Concepts','Sessions','Study Mins','Joined'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
                                        <tbody>
                                            {users.length === 0
                                                ? <tr><td colSpan={10} style={{ ...s.td, color: '#888', textAlign: 'center' }}>No users</td></tr>
                                                : users.map(u => (
                                                    <tr key={u.id} style={s.tr}>
                                                        <td style={s.tdMuted}>{u.id}</td>
                                                        <td style={s.td}>{u.name}</td>
                                                        <td style={s.tdMuted}>{u.email}</td>
                                                        <td style={s.td}><span style={{ ...s.badge, background: u.role === 'staff' ? '#7c3aed33' : '#0ea5e933', color: u.role === 'staff' ? '#a78bfa' : '#38bdf8' }}>{u.role || 'student'}</span></td>
                                                        <td style={{ ...s.td, textAlign: 'center' }}>{u.streak ?? 0} 🔥</td>
                                                        <td style={{ ...s.td, textAlign: 'center' }}>{u.subject_count}</td>
                                                        <td style={{ ...s.td, textAlign: 'center' }}>{u.concept_count}</td>
                                                        <td style={{ ...s.td, textAlign: 'center' }}>{u.session_count}</td>
                                                        <td style={{ ...s.td, textAlign: 'center' }}>{u.total_minutes}</td>
                                                        <td style={s.tdMuted}>{new Date(u.created_at).toLocaleDateString()}</td>
                                                    </tr>
                                                ))}
                                        </tbody>
                                    </table>
                                )}

                                {/* subjects */}
                                {dbTable === 'subjects' && (
                                    <table style={s.table}>
                                        <thead><tr>{['ID','Name','Color','Icon','Owner','Concepts','Avg Mastery','Created'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
                                        <tbody>
                                            {subjects.length === 0
                                                ? <tr><td colSpan={8} style={{ ...s.td, color: '#888', textAlign: 'center' }}>No subjects</td></tr>
                                                : subjects.map(sub => (
                                                    <tr key={sub.id} style={s.tr}>
                                                        <td style={s.tdMuted}>{sub.id}</td>
                                                        <td style={s.td}>{sub.name}</td>
                                                        <td style={s.td}>
                                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                                                <span style={{ width: 12, height: 12, borderRadius: '50%', background: sub.color, display: 'inline-block' }} />
                                                                {sub.color}
                                                            </span>
                                                        </td>
                                                        <td style={s.td}>{sub.icon}</td>
                                                        <td style={s.td}><span style={{ color: '#64748b', fontSize: '11px' }}>#{sub.user_id}</span> {sub.user_name}</td>
                                                        <td style={{ ...s.td, textAlign: 'center' }}>{sub.concept_count}</td>
                                                        <td style={s.td}><MasteryBar value={Number(sub.avg_mastery)} /></td>
                                                        <td style={s.tdMuted}>{new Date(sub.created_at).toLocaleDateString()}</td>
                                                    </tr>
                                                ))}
                                        </tbody>
                                    </table>
                                )}

                                {/* concepts */}
                                {dbTable === 'concepts' && (
                                    <table style={s.table}>
                                        <thead><tr>{['ID','Name','Subject','Owner','Mastery','Status','Sessions','Created'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
                                        <tbody>
                                            {concepts.length === 0
                                                ? <tr><td colSpan={8} style={{ ...s.td, color: '#888', textAlign: 'center' }}>No concepts</td></tr>
                                                : concepts.map(c => (
                                                    <tr key={c.id} style={s.tr}>
                                                        <td style={s.tdMuted}>{c.id}</td>
                                                        <td style={s.td}>{c.name}</td>
                                                        <td style={s.tdMuted}>{c.subject_name}</td>
                                                        <td style={s.tdMuted}>{c.user_name}</td>
                                                        <td style={s.td}><MasteryBar value={c.mastery} /></td>
                                                        <td style={s.td}><span style={{ ...s.badge, ...statusColor(c.status) }}>{c.status}</span></td>
                                                        <td style={{ ...s.td, textAlign: 'center' }}>{c.session_count}</td>
                                                        <td style={s.tdMuted}>{new Date(c.created_at).toLocaleDateString()}</td>
                                                    </tr>
                                                ))}
                                        </tbody>
                                    </table>
                                )}

                                {/* sessions */}
                                {dbTable === 'sessions' && (
                                    <table style={s.table}>
                                        <thead><tr>{['ID','Student','Subject','Concept','Score','Mins','Notes','Date'].map(h => <th key={h} style={s.th}>{h}</th>)}</tr></thead>
                                        <tbody>
                                            {sessions.length === 0
                                                ? <tr><td colSpan={8} style={{ ...s.td, color: '#888', textAlign: 'center' }}>No sessions</td></tr>
                                                : sessions.map(ss => (
                                                    <tr key={ss.id} style={s.tr}>
                                                        <td style={s.tdMuted}>{ss.id}</td>
                                                        <td style={s.td}>{ss.user_name}</td>
                                                        <td style={s.tdMuted}>{ss.subject_name}</td>
                                                        <td style={s.td}>{ss.concept_name}</td>
                                                        <td style={{ ...s.td, textAlign: 'center' }}>
                                                            <span style={{ fontWeight: 600, color: ss.score >= 80 ? '#4ADE80' : ss.score >= 50 ? '#E8C547' : '#FF6B6B' }}>{ss.score}%</span>
                                                        </td>
                                                        <td style={{ ...s.td, textAlign: 'center' }}>{ss.duration}</td>
                                                        <td style={{ ...s.tdMuted, maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis' }}>{ss.notes || '—'}</td>
                                                        <td style={s.tdMuted}>{new Date(ss.studied_at).toLocaleString()}</td>
                                                    </tr>
                                                ))}
                                        </tbody>
                                    </table>
                                )}

                            </div>
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}

function MasteryBar({ value }) {
    const pct = Math.max(0, Math.min(100, value));
    const color = pct >= 80 ? '#4ADE80' : pct >= 60 ? '#60A5FA' : pct >= 20 ? '#E8C547' : '#FF6B6B';
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 56, height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: color, borderRadius: 3 }} />
            </div>
            <span style={{ fontSize: '11px', color }}>{pct}%</span>
        </div>
    );
}

function statusColor(status) {
    return { mastered: { background: '#4ADE8022', color: '#4ADE80' }, learning: { background: '#60A5FA22', color: '#60A5FA' }, struggling: { background: '#E8C54722', color: '#E8C547' }, new: { background: 'rgba(255,255,255,0.06)', color: '#888' } }[status] || { background: 'rgba(255,255,255,0.06)', color: '#888' };
}

const s = {
    center:       { display: 'flex', minHeight: '100vh', background: '#0A0A0A', color: '#E8E8E8', alignItems: 'center', justifyContent: 'center', fontFamily: "'Inter', sans-serif" },
    layout:       { minHeight: '100vh', background: '#0A0A0A', color: '#E8E8E8', fontFamily: "'Inter', sans-serif" },
    header:       { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 40px', borderBottom: '1px solid rgba(255,255,255,0.1)' },
    tabBar:       { display: 'flex', gap: '4px', padding: '0 40px', borderBottom: '1px solid rgba(255,255,255,0.08)', background: '#0e0e0e' },
    tab:          { background: 'none', border: 'none', color: '#888', padding: '14px 20px', cursor: 'pointer', fontSize: '14px', borderBottom: '2px solid transparent' },
    tabActive:    { color: '#fff', borderBottom: '2px solid #7c3aed' },
    subTabBar:    { display: 'flex', gap: '4px', background: 'rgba(255,255,255,0.04)', borderRadius: '8px', padding: '4px' },
    subTab:       { background: 'none', border: 'none', color: '#888', padding: '6px 14px', cursor: 'pointer', fontSize: '13px', borderRadius: '6px' },
    subTabActive: { background: 'rgba(124,58,237,0.25)', color: '#a78bfa' },
    countBadge:   { background: 'rgba(255,255,255,0.12)', color: '#ccc', borderRadius: '10px', padding: '1px 6px', fontSize: '11px' },
    refreshBtn:   { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: '#aaa', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '13px' },
    main:         { padding: '40px', maxWidth: '1100px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' },
    panel:        { background: '#141414', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '14px', padding: '24px' },
    panelTitle:   { margin: '0 0 4px', color: '#fff', fontSize: '16px' },
    form:         { display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '16px' },
    input:        { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#fff', padding: '12px 16px', borderRadius: '8px', fontSize: '14px' },
    btn:          { background: 'rgba(255,255,255,0.1)', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' },
    primaryBtn:   { background: '#7c3aed', color: '#fff', border: 'none', padding: '12px 20px', borderRadius: '8px', cursor: 'pointer', fontWeight: '600' },
    delBtn:       { background: 'rgba(255,80,80,0.1)', color: '#FF6B6B', border: '1px solid rgba(255,80,80,0.3)', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', flexShrink: 0 },
    list:         { display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '16px' },
    card:         { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)', padding: '16px', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' },
    badge:        { display: 'inline-block', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: 'bold' },
    error:        { background: '#2a0a0a', color: '#FF6B6B', padding: '12px', borderRadius: '8px', border: '1px solid rgba(255,80,80,0.3)' },
    table:        { width: '100%', borderCollapse: 'collapse', fontSize: '13px' },
    th:           { textAlign: 'left', padding: '10px 12px', color: '#888', fontWeight: '600', borderBottom: '1px solid rgba(255,255,255,0.08)', whiteSpace: 'nowrap' },
    td:           { padding: '10px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)', color: '#E8E8E8', whiteSpace: 'nowrap' },
    tdMuted:      { padding: '10px 12px', borderBottom: '1px solid rgba(255,255,255,0.04)', color: '#888', fontSize: '12px', whiteSpace: 'nowrap' },
    tr:           { transition: 'background 0.12s' },
};
