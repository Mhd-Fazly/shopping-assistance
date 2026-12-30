import React, { useEffect, useState } from 'react';

const API_URL = 'http://localhost:8080/api/requests';
const AUTH_URL = 'http://localhost:8080/api/auth';
const STEPS = ['PENDING', 'ACCEPTED', 'SHOPPING', 'DELIVERED'];

const EMPTY_FORM = {
  itemName: '',
  quantity: 1,
  budget: '',
  deliveryFee: 300,
  preferredStore: '',
  deliveryAddress: '',
  phoneNumber: '',
  paymentMethod: 'COD',
  notes: ''
};

function ProgressTracker({ status }) {
  const currentIndex = Math.max(0, STEPS.indexOf(status));
  return (
    <div className="progress-track">
      {STEPS.map((step, idx) => {
        const isDone = status === 'DELIVERED' || idx < currentIndex;
        const isActive = status !== 'DELIVERED' && idx === currentIndex;
        const cls = isDone ? 'done' : isActive ? 'active' : '';
        return (
          <div className={`progress-step ${cls}`} key={step}>
            <div className="progress-bar" />
            <span>{step}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });

  const [isRegister, setIsRegister] = useState(false);
  const [authForm, setAuthForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'CUSTOMER'
  });
  const [authError, setAuthError] = useState('');

  const [requests, setRequests] = useState([]);
  const [filterTab, setFilterTab] = useState('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);

  async function loadRequests() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Could not load requests from backend');
      const data = await res.json();
      setRequests(data);
      setError('');
    } catch (e) {
      setError('Cannot connect to backend at http://localhost:8080. Make sure Spring Boot is running.');
    }
  }

  useEffect(() => {
    if (!user) return;
    loadRequests();
    const timer = setInterval(loadRequests, 5000);
    return () => clearInterval(timer);
  }, [user]);

  async function handleAuthSubmit(e) {
    e.preventDefault();
    setAuthError('');
    const endpoint = isRegister ? '/register' : '/login';
    const payload = isRegister
      ? authForm
      : { email: authForm.email, password: authForm.password };

    try {
      const res = await fetch(`${AUTH_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      localStorage.setItem('user', JSON.stringify(data));
      setUser(data);
      setFilterTab('ACTIVE');
      setSearchQuery('');
      setEditingId(null);
      setAuthForm({ fullName: '', email: '', password: '', role: 'CUSTOMER' });
    } catch (e) {
      setAuthError('Cannot connect to backend. Make sure Spring Boot is running.');
    }
  }

  function handleLogout() {
    localStorage.removeItem('user');
    setUser(null);
  }

  function startEdit(r) {
    setEditingId(r.id);
    setForm({
      itemName: r.itemName || '',
      quantity: r.quantity || 1,
      budget: r.budget || '',
      deliveryFee: r.deliveryFee ?? 300,
      preferredStore: r.preferredStore || '',
      deliveryAddress: r.deliveryAddress || '',
      phoneNumber: r.phoneNumber || '',
      paymentMethod: r.paymentMethod || 'COD',
      notes: r.notes || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(EMPTY_FORM);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        customerId: user.id,
        customerName: user.fullName,
        quantity: Number(form.quantity),
        budget: Number(form.budget),
        deliveryFee: Number(form.deliveryFee || 0)
      };

      const url = editingId ? `${API_URL}/${editingId}` : API_URL;
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to save request.');
        return;
      }

      setForm(EMPTY_FORM);
      setEditingId(null);
      setFilterTab('ACTIVE');
      loadRequests();
    } catch (e) {
      setError('Failed to save request. Check backend terminal for details.');
    }
  }

  async function acceptOrder(id) {
    setError('');
    try {
      const res = await fetch(`${API_URL}/${id}/accept`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopperId: user.id,
          shopperName: user.fullName
        })
      });
      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Could not accept order.');
        return;
      }
      loadRequests();
    } catch (e) {
      setError('Failed to accept order.');
    }
  }

  async function updateStatus(id, status) {
    await fetch(`${API_URL}/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    });
    loadRequests();
  }

  async function removeRequest(id) {
    await fetch(`${API_URL}/${id}`, { method: 'DELETE' });
    if (editingId === id) cancelEdit();
    loadRequests();
  }

  if (!user) {
    return (
      <div className="container">
        <div style={{ textAlign: 'center', margin: '24px 0' }}>
          <h1>Shopping Assistance</h1>
          <p className="subtitle">
            {isRegister ? 'Create your account to get started' : 'Log in to track or deliver orders'}
          </p>
        </div>

        <div className="card">
          <h2>{isRegister ? 'Register' : 'Login'}</h2>
          {authError && <div className="error">{authError}</div>}

          <form onSubmit={handleAuthSubmit} className="grid">
            {isRegister && (
              <>
                <div className="full">
                  <label>Full Name</label>
                  <input
                    required
                    value={authForm.fullName}
                    onChange={(e) => setAuthForm({ ...authForm, fullName: e.target.value })}
                    placeholder="e.g. Fazyy"
                  />
                </div>
                <div className="full">
                  <label>Account Type</label>
                  <select
                    value={authForm.role}
                    onChange={(e) => setAuthForm({ ...authForm, role: e.target.value })}
                  >
                    <option value="CUSTOMER">Customer (post shopping requests)</option>
                    <option value="SHOPPER">Shopper / Rider (accept & deliver)</option>
                  </select>
                </div>
              </>
            )}

            <div className="full">
              <label>Email</label>
              <input
                type="email"
                required
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                placeholder="you@example.com"
              />
            </div>

            <div className="full">
              <label>Password</label>
              <input
                type="password"
                required
                minLength={isRegister ? 6 : 1}
                value={authForm.password}
                onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                placeholder="At least 6 characters"
              />
            </div>

            <div className="full">
              <button type="submit" style={{ width: '100%' }}>
                {isRegister ? 'Create Account' : 'Login'}
              </button>
            </div>
          </form>

          <p className="meta" style={{ marginTop: '14px', textAlign: 'center' }}>
            {isRegister ? 'Already have an account? ' : "Don't have an account? "}
            <a
              href="#"
              onClick={(e) => {
                e.preventDefault();
                setAuthError('');
                setIsRegister(!isRegister);
              }}
            >
              {isRegister ? 'Login here' : 'Register here'}
            </a>
          </p>
        </div>
      </div>
    );
  }

  const myCustomerRequests = requests.filter(
    (r) => r.customerId === user.id || (!r.customerId && r.customerName === user.fullName)
  );
  const availableRequests = requests.filter((r) => r.status === 'PENDING');
  const myShopperJobs = requests.filter((r) => r.shopperId === user.id);

  const statList = user.role === 'CUSTOMER' ? myCustomerRequests : myShopperJobs;
  const activeCount = statList.filter((r) => r.status !== 'DELIVERED').length;
  const deliveredCount = statList.filter((r) => r.status === 'DELIVERED').length;

  const totalEarnings = myShopperJobs
    .filter((r) => r.status === 'DELIVERED')
    .reduce((sum, r) => sum + Number(r.deliveryFee || 0), 0);

  const matchesSearch = (r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return [r.itemName, r.customerName, r.preferredStore, r.deliveryAddress]
      .filter(Boolean)
      .some((field) => field.toLowerCase().includes(q));
  };

  const filterByTab = (list) => {
    if (filterTab === 'ACTIVE') return list.filter((r) => r.status !== 'DELIVERED');
    if (filterTab === 'DELIVERED') return list.filter((r) => r.status === 'DELIVERED');
    return list;
  };

  const displayedCustomerRequests = filterByTab(myCustomerRequests).filter(matchesSearch);
  const displayedAvailableRequests = availableRequests.filter(matchesSearch);
  const displayedShopperJobs = filterByTab(myShopperJobs).filter(matchesSearch);

  const renderTabs = () => (
    <div className="tabs">
      <button
        type="button"
        className={`tab-btn ${filterTab === 'ACTIVE' ? 'active' : ''}`}
        onClick={() => setFilterTab('ACTIVE')}
      >
        Active ({activeCount})
      </button>
      <button
        type="button"
        className={`tab-btn ${filterTab === 'DELIVERED' ? 'active' : ''}`}
        onClick={() => setFilterTab('DELIVERED')}
      >
        Delivered ({deliveredCount})
      </button>
      <button
        type="button"
        className={`tab-btn ${filterTab === 'ALL' ? 'active' : ''}`}
        onClick={() => setFilterTab('ALL')}
      >
        All ({statList.length})
      </button>
    </div>
  );

  return (
    <div className="container">
      <div className="topbar">
        <div>
          <h1>Shopping Assistance</h1>
          <p className="subtitle">
            Signed in as <strong>{user.fullName}</strong>
            <span className="role-pill">{user.role}</span>
          </p>
        </div>
        <div className="actions">
          <button className="secondary" onClick={loadRequests}>Refresh</button>
          <button className="danger" onClick={handleLogout}>Logout</button>
        </div>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-value">
            {user.role === 'CUSTOMER' ? myCustomerRequests.length : availableRequests.length}
          </div>
          <div className="stat-label">
            {user.role === 'CUSTOMER' ? 'Total Orders' : 'Available'}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{activeCount}</div>
          <div className="stat-label">In Progress</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{deliveredCount}</div>
          <div className="stat-label">Delivered</div>
        </div>
      </div>

      {user.role === 'SHOPPER' && (
        <div className="earnings-banner">
          <span>Total Delivery Earnings ({deliveredCount} delivered)</span>
          <strong>LKR {totalEarnings.toFixed(2)}</strong>
        </div>
      )}

      {user.role === 'CUSTOMER' ? (
        <>
          <div className="card">
            <h2>{editingId ? 'Edit Shopping Request' : 'New Shopping Request'}</h2>
            <form onSubmit={handleSubmit} className="grid">
              <div>
                <label>Item Name</label>
                <input
                  required
                  value={form.itemName}
                  onChange={(e) => setForm({ ...form, itemName: e.target.value })}
                  placeholder="e.g. Laptop Stand"
                />
              </div>
              <div>
                <label>Quantity</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={form.quantity}
                  onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                />
              </div>
              <div>
                <label>Item Budget (LKR)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={form.budget}
                  onChange={(e) => setForm({ ...form, budget: e.target.value })}
                  placeholder="e.g. 5000"
                />
              </div>
              <div>
                <label>Delivery Fee (LKR)</label>
                <input
                  type="number"
                  min="0"
                  step="10"
                  required
                  value={form.deliveryFee}
                  onChange={(e) => setForm({ ...form, deliveryFee: e.target.value })}
                />
              </div>
              <div>
                <label>Preferred Store</label>
                <input
                  value={form.preferredStore}
                  onChange={(e) => setForm({ ...form, preferredStore: e.target.value })}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label>Payment Method</label>
                <select
                  value={form.paymentMethod}
                  onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                >
                  <option value="COD">Cash on Delivery (COD)</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
              <div>
                <label>Delivery Address</label>
                <input
                  required
                  value={form.deliveryAddress}
                  onChange={(e) => setForm({ ...form, deliveryAddress: e.target.value })}
                  placeholder="e.g. 42 Main Street, Kandy"
                />
              </div>
              <div>
                <label>Phone Number</label>
                <input
                  type="tel"
                  required
                  value={form.phoneNumber}
                  onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                  placeholder="e.g. 077 123 4567"
                />
              </div>
              <div className="full">
                <label>Notes</label>
                <textarea
                  rows="2"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Color, size, or delivery instructions"
                />
              </div>
              <div className="full actions">
                <button type="submit" style={{ flex: 1 }}>
                  {editingId ? 'Save Changes' : 'Post Request'}
                </button>
                {editingId && (
                  <button type="button" className="secondary" onClick={cancelEdit}>
                    Cancel Edit
                  </button>
                )}
              </div>
            </form>
          </div>

          <div className="card">
            <h2>My Requests</h2>
            <input
              className="search-input"
              placeholder="Search by item, store, or address..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {renderTabs()}
            {displayedCustomerRequests.length === 0 ? (
              <p className="meta">No matching requests here.</p>
            ) : (
              displayedCustomerRequests.map((r) => (
                <div className="item" key={r.id}>
                  <div className="item-header">
                    <div className="item-title">
                      {r.itemName} <span className="meta">(x{r.quantity})</span>
                    </div>
                    <div className="item-price">LKR {r.budget}</div>
                  </div>
                  <div className="meta">
                    Fee: LKR {r.deliveryFee ?? 300} • {r.paymentMethod}
                    {r.preferredStore ? ` • ${r.preferredStore}` : ''}
                    {r.shopperName ? ` • Shopper: ${r.shopperName}` : ''}
                  </div>
                  {(r.deliveryAddress || r.phoneNumber) && (
                    <div className="meta">
                      {r.deliveryAddress ? `📍 ${r.deliveryAddress}` : ''}
                      {r.deliveryAddress && r.phoneNumber ? ' • ' : ''}
                      {r.phoneNumber ? `📞 ${r.phoneNumber}` : ''}
                    </div>
                  )}
                  {r.notes && <div className="meta">{r.notes}</div>}
                  <ProgressTracker status={r.status} />
                  <div className="item-footer">
                    <span className={`badge badge-${r.status}`}>{r.status}</span>
                    {r.status === 'PENDING' && (
                      <div className="actions">
                        <button className="secondary" onClick={() => startEdit(r)}>Edit</button>
                        <button className="danger" onClick={() => removeRequest(r.id)}>Cancel</button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      ) : (
        <>
          <div className="card">
            <h2>Available Requests ({displayedAvailableRequests.length})</h2>
            <input
              className="search-input"
              placeholder="Search by item, customer, store, or address..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {displayedAvailableRequests.length === 0 ? (
              <p className="meta">No pending requests match right now.</p>
            ) : (
              displayedAvailableRequests.map((r) => (
                <div className="item" key={r.id}>
                  <div className="item-header">
                    <div className="item-title">
                      {r.itemName} <span className="meta">(x{r.quantity})</span>
                    </div>
                    <div className="item-price">Fee: LKR {r.deliveryFee ?? 300}</div>
                  </div>
                  <div className="meta">
                    Budget: LKR {r.budget} • Customer: {r.customerName} • {r.paymentMethod}
                    {r.preferredStore ? ` • ${r.preferredStore}` : ''}
                  </div>
                  {(r.deliveryAddress || r.phoneNumber) && (
                    <div className="meta">
                      {r.deliveryAddress ? `📍 ${r.deliveryAddress}` : ''}
                      {r.deliveryAddress && r.phoneNumber ? ' • ' : ''}
                      {r.phoneNumber ? `📞 ${r.phoneNumber}` : ''}
                    </div>
                  )}
                  {r.notes && <div className="meta">{r.notes}</div>}
                  <div className="item-footer">
                    <span className="badge badge-PENDING">PENDING</span>
                    <button onClick={() => acceptOrder(r.id)}>Accept Order</button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="card">
            <h2>My Jobs</h2>
            {renderTabs()}
            {displayedShopperJobs.length === 0 ? (
              <p className="meta">No matching jobs here.</p>
            ) : (
              displayedShopperJobs.map((r) => (
                <div className="item" key={r.id}>
                  <div className="item-header">
                    <div className="item-title">
                      {r.itemName} <span className="meta">(x{r.quantity})</span>
                    </div>
                    <div className="item-price">Fee: LKR {r.deliveryFee ?? 300}</div>
                  </div>
                  <div className="meta">
                    Budget: LKR {r.budget} • Customer: {r.customerName} • {r.paymentMethod}
                    {r.preferredStore ? ` • ${r.preferredStore}` : ''}
                  </div>
                  {(r.deliveryAddress || r.phoneNumber) && (
                    <div className="meta">
                      {r.deliveryAddress ? `📍 ${r.deliveryAddress}` : ''}
                      {r.deliveryAddress && r.phoneNumber ? ' • ' : ''}
                      {r.phoneNumber ? `📞 ${r.phoneNumber}` : ''}
                    </div>
                  )}
                  {r.notes && <div className="meta">{r.notes}</div>}
                  <ProgressTracker status={r.status} />
                  <div className="item-footer">
                    <span className={`badge badge-${r.status}`}>{r.status}</span>
                    <select
                      style={{ width: 'auto' }}
                      value={r.status}
                      onChange={(e) => updateStatus(r.id, e.target.value)}
                    >
                      <option value="ACCEPTED">ACCEPTED</option>
                      <option value="SHOPPING">SHOPPING</option>
                      <option value="DELIVERED">DELIVERED</option>
                    </select>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}