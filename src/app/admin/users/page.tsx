'use client';
import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FiSearch, FiSlash, FiCheckCircle, FiTrash2 } from 'react-icons/fi';

export default function AdminUsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [page, setPage] = useState(1);
  const [userPendingDeletion, setUserPendingDeletion] = useState<any | null>(null);
  const [userPendingBlock, setUserPendingBlock] = useState<any | null>(null);
  const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
  const [blockingUserId, setBlockingUserId] = useState<string | null>(null);

  const fetchUsers = () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), limit: '20', ...(search && { search }), ...(filterStatus && { status: filterStatus }) });
    fetch(`/api/users?${params}`).then(r => r.json()).then(d => {
      setUsers(d.users || []);
      setTotal(d.pagination?.total || 0);
      setLoading(false);
    });
  };

  useEffect(() => { fetchUsers(); }, [page, search, filterStatus]);

  const toggleStatus = async (userId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'blocked' ? 'active' : 'blocked';
    setBlockingUserId(userId);
    try {
      const response = await fetch(`/api/users/${userId}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: newStatus }) });
      if (!response.ok) throw new Error('Failed to update user status');
      toast.success(`User ${newStatus}`);
      setUserPendingBlock(null);
      fetchUsers();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to update user status');
    } finally {
      setBlockingUserId(null);
    }
  };

  const deleteUser = async () => {
    if (!userPendingDeletion) return;
    const userId = userPendingDeletion._id;
    setDeletingUserId(userId);
    try {
      const response = await fetch(`/api/users/${userId}`, { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to delete user');

      toast.success('User deleted');
      setUserPendingDeletion(null);
      if (users.length === 1 && page > 1) {
        setPage(currentPage => currentPage - 1);
      } else {
        await fetchUsers();
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete user');
    } finally {
      setDeletingUserId(null);
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ fontSize: '1.6rem' }}>Users ({total})</h1>
      </div>

      {/* Stats mini */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 14, marginBottom: 20 }}>
        {[
          { label: 'Total Users', value: total, color: 'var(--accent)' },
          { label: 'Active', value: users.filter(u => u.status === 'active').length, color: 'var(--green)' },
          { label: 'Blocked', value: users.filter(u => u.status === 'blocked').length, color: 'var(--accent)' },
        ].map(s => (
          <div key={s.label} className="card" style={{ padding: '14px 16px' }}>
            <div style={{ fontSize: '1.4rem', fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="card" style={{ padding: '14px 16px', marginBottom: 20, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
          <FiSearch size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input className="input" placeholder="Search by name or email..." value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 36 }} />
        </div>
        <select className="input" value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ width: 'auto' }}>
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="blocked">Blocked</option>
        </select>
      </div>

      <div className="card">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>S.No</th>
                <th>User</th>
                <th>Phone</th>
                <th>Orders</th>
                <th>Total Spent</th>
                <th>Cart Items</th>
                <th>Wishlist</th>
                <th>Joined</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                [...Array(5)].map((_, i) => <tr key={i}><td colSpan={10}><div style={{ height: 20, background: 'var(--bg-secondary)', borderRadius: 4 }} /></td></tr>)
              ) : users.map((user, idx) => (
                <tr key={user._id}>
                  <td style={{ fontSize: 13, color: 'var(--text-muted)' }}>{(page-1)*20+idx+1}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      {user.image
                        ? <img src={user.image} alt="" style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }} />
                        : <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--accent-light)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent)', fontWeight: 600, fontSize: 13 }}>{user.name?.[0]}</div>}
                      <div>
                        <div style={{ fontWeight: 500, fontSize: 13 }}>{user.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{user.email}</div>
                      </div>
                    </div>
                  </td>
                  <td style={{ fontSize: 13 }}>{user.phone || '—'}</td>
                  <td style={{ textAlign: 'center' }}><span className="badge badge-gold">{user.orderCount || 0}</span></td>
                  <td style={{ fontWeight: 600, fontSize: 13 }}>₹{(user.totalSpent || 0).toLocaleString()}</td>
                  <td style={{ textAlign: 'center', fontSize: 13 }}>{user.cart?.length || 0}</td>
                  <td style={{ textAlign: 'center', fontSize: 13 }}>{user.wishlist?.length || 0}</td>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>{new Date(user.createdAt).toLocaleDateString()}</td>
                  <td><span className={`badge ${user.status === 'active' ? 'badge-green' : 'badge-red'}`}>{user.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button onClick={() => user.status === 'blocked' ? void toggleStatus(user._id, user.status) : setUserPendingBlock(user)}
                        style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12, background: user.status === 'blocked' ? 'var(--green-light)' : 'var(--accent-light)', color: user.status === 'blocked' ? 'var(--green)' : 'var(--accent)' }}>
                        {user.status === 'blocked' ? <FiCheckCircle size={12} /> : <FiSlash size={12} />}
                        {user.status === 'blocked' ? 'Approve' : 'Block'}
                      </button>
                      <button onClick={() => setUserPendingDeletion(user)}
                        style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 7, border: 'none', cursor: 'pointer', fontSize: 12, background: 'var(--accent-light)', color: 'var(--accent)' }}>
                        <FiTrash2 size={12} />
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {total > 20 && (
          <div style={{ padding: '14px 16px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'center', gap: 8 }}>
            {[...Array(Math.ceil(total / 20))].map((_, i) => (
              <button key={i} onClick={() => setPage(i+1)} style={{ width: 32, height: 32, borderRadius: 6, border: '1px solid', borderColor: page===i+1?'var(--accent)':'var(--border)', background: page===i+1?'var(--accent)':'var(--surface)', color: page===i+1?'#fff':'var(--text-primary)', cursor: 'pointer', fontSize: 13 }}>{i+1}</button>
            ))}
          </div>
        )}
      </div>

      {userPendingDeletion && (
        <div className="overlay" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="delete-user-title" style={{ background: 'var(--surface)', borderRadius: 16, width: '90vw', maxWidth: 420, padding: 24, boxShadow: 'var(--shadow-lg)' }}>
            <h2 id="delete-user-title" style={{ fontSize: '1.1rem', marginBottom: 12 }}>Confirm Delete</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 24 }}>Are you sure you want to delete this user?</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button onClick={() => setUserPendingDeletion(null)} disabled={deletingUserId !== null} className="btn-secondary">Cancel</button>
              <button onClick={() => void deleteUser()} disabled={deletingUserId !== null} className="btn-primary">
                {deletingUserId ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {userPendingBlock && (
        <div className="overlay" role="presentation">
          <div role="dialog" aria-modal="true" aria-labelledby="block-user-title" style={{ background: 'var(--surface)', borderRadius: 16, width: '90vw', maxWidth: 420, padding: 24, boxShadow: 'var(--shadow-lg)' }}>
            <h2 id="block-user-title" style={{ fontSize: '1.1rem', marginBottom: 12 }}>Confirm Block</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 24 }}>Are you sure you want to block this user?</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button onClick={() => setUserPendingBlock(null)} disabled={blockingUserId !== null} className="btn-secondary">Cancel</button>
              <button onClick={() => void toggleStatus(userPendingBlock._id, userPendingBlock.status)} disabled={blockingUserId !== null} className="btn-primary">
                {blockingUserId ? 'Blocking…' : 'Block'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
