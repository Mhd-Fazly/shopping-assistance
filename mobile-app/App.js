import React, { useEffect, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  Alert,
  StatusBar,
  Linking,
  ActivityIndicator,
  Modal,
  Switch,
  Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';

const BASE_URL = 'http://192.168.74.39:8080/api';
const API_URL = `${BASE_URL}/requests`;
const AUTH_URL = `${BASE_URL}/auth`;
const STEPS = ['PENDING', 'ACCEPTED', 'SHOPPING', 'DELIVERED'];

const CATEGORIES = [
  { key: 'Grocery', icon: '🛒', store: 'Keells / Cargills' },
  { key: 'Pharmacy', icon: '💊', store: 'Pharmacy' },
  { key: 'Food', icon: '🍔', store: 'Restaurant' },
  { key: 'Electronics', icon: '🔌', store: 'Tech Shop' },
  { key: 'Custom', icon: '📦', store: '' },
];

const SCHEDULE_SLOTS = ['Deliver Now', 'Today 2:00 PM', 'Today 6:00 PM', 'Tomorrow Morning'];
const QUICK_NOTES = ['At the store', 'In checkout queue', 'On the way', 'Outside your gate'];
const CANCEL_REASONS = ['Changed mind', 'Store closed', 'Items unavailable', 'Too long to wait'];
const VEHICLE_TYPES = ['Bike', 'Tuk', 'Car'];
const PAYMENT_METHODS = ['COD', 'Card'];

const BADGE_COLORS = {
  PENDING: { bg: '#fef3c7', text: '#92400e' },
  ACCEPTED: { bg: '#dbeafe', text: '#1e40af' },
  SHOPPING: { bg: '#ede9fe', text: '#5b21b6' },
  DELIVERED: { bg: '#dcfce7', text: '#166534' },
  CANCELLED: { bg: '#fee2e2', text: '#991b1b' },
};

const EMPTY_FORM = {
  budget: '',
  preferredStore: '',
  deliveryAddress: '',
  phoneNumber: '',
  paymentMethod: 'COD',
  scheduledTime: 'Deliver Now',
  notes: '',
};

const EMPTY_PROFILE = {
  phone: '',
  address: '',
  addressLabel: 'Home',
  deliveryNotes: '',
  preferredPayment: 'COD',
  vehicleType: 'Bike',
  vehiclePlate: '',
  serviceArea: '',
};

const createEmptyItem = () => ({ id: `${Date.now()}-${Math.random()}`, name: '', qty: '1' });

function serializeItems(items) {
  return items
    .map((it) => ({
      name: it.name.trim(),
      qty: Math.max(1, parseInt(it.qty, 10) || 1),
    }))
    .filter((it) => it.name.length > 0)
    .map((it) => `${it.qty}x ${it.name}`)
    .join(', ');
}

function parseItems(itemName, fallbackQty = 1) {
  const raw = String(itemName || '').trim();
  if (!raw) return [{ id: '0', name: '', qty: String(fallbackQty || 1) }];

  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);

  return parts.map((part, idx) => {
    const match = part.match(/^(\d+)\s*x\s+(.+)$/i);
    if (match) {
      return { id: `item-${idx}`, qty: match[1], name: match[2].trim() };
    }
    return {
      id: `item-${idx}`,
      qty: idx === 0 && parts.length === 1 ? String(fallbackQty || 1) : '1',
      name: part,
    };
  });
}

function safeParseJson(str) {
  try {
    return str ? JSON.parse(str) : {};
  } catch {
    return {};
  }
}

function formatWhatsAppNumber(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `94${digits.slice(1)}`;
  if (digits.startsWith('94')) return digits;
  return digits;
}

function isSameDay(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function isWithinDays(dateStr, days) {
  if (!dateStr) return false;
  const diff = Date.now() - new Date(dateStr).getTime();
  return diff >= 0 && diff <= days * 24 * 60 * 60 * 1000;
}

function ProgressTracker({ status }) {
  if (status === 'CANCELLED') {
    return (
      <View style={[styles.badge, { backgroundColor: '#fee2e2', alignSelf: 'flex-start' }]}>
        <Text style={[styles.badgeText, { color: '#991b1b' }]}>ORDER CANCELLED</Text>
      </View>
    );
  }
  const currentIndex = Math.max(0, STEPS.indexOf(status));
  return (
    <View style={styles.progressTrack}>
      {STEPS.map((step, idx) => {
        const isDone = status === 'DELIVERED' || idx < currentIndex;
        const isActive = status !== 'DELIVERED' && idx === currentIndex;
        const barColor = isDone ? '#16a34a' : isActive ? '#2e586a' : '#e2e8f0';
        const textColor = isDone ? '#16a34a' : isActive ? '#2e586a' : '#94a3b8';
        return (
          <View style={styles.progressStep} key={step}>
            <View style={[styles.progressBar, { backgroundColor: barColor }]} />
            <Text style={[styles.progressText, { color: textColor }]}>{step}</Text>
          </View>
        );
      })}
    </View>
  );
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);
  const [isRegister, setIsRegister] = useState(false);
  const [authForm, setAuthForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'CUSTOMER',
  });
  const [authError, setAuthError] = useState('');

  const [activeTab, setActiveTab] = useState('HOME');
  const [requestModalVisible, setRequestModalVisible] = useState(false);
  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [cancelModalOrderId, setCancelModalOrderId] = useState(null);
  const [billPreviewUri, setBillPreviewUri] = useState(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [isOnline, setIsOnline] = useState(true);

  const [profile, setProfile] = useState(EMPTY_PROFILE);
  const [requests, setRequests] = useState([]);
  const [filterTab, setFilterTab] = useState('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [feeDrafts, setFeeDrafts] = useState({});
  const [billDrafts, setBillDrafts] = useState({});
  const [otpDrafts, setOtpDrafts] = useState({});
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [items, setItems] = useState([createEmptyItem()]);
  const [form, setForm] = useState(EMPTY_FORM);

  function extractProfile(u) {
    return {
      phone: u?.phone || '',
      address: u?.address || '',
      addressLabel: u?.addressLabel || 'Home',
      deliveryNotes: u?.deliveryNotes || '',
      preferredPayment: u?.preferredPayment || 'COD',
      vehicleType: u?.vehicleType || 'Bike',
      vehiclePlate: u?.vehiclePlate || '',
      serviceArea: u?.serviceArea || '',
    };
  }

  async function hydrateProfile(u) {
    if (!u) {
      setProfile(EMPTY_PROFILE);
      return;
    }
    const localRaw = await AsyncStorage.getItem(`profile_${u.id}`);
    const local = localRaw ? JSON.parse(localRaw) : {};
    setProfile({ ...EMPTY_PROFILE, ...local, ...extractProfile(u) });
  }

  useEffect(() => {
    (async () => {
      try {
        const savedUser = await AsyncStorage.getItem('user');
        if (savedUser) {
          const parsed = JSON.parse(savedUser);
          setUser(parsed);
          await hydrateProfile(parsed);
        }
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  async function loadRequests() {
    try {
      const res = await fetch(API_URL);
      if (!res.ok) throw new Error('Could not load requests');
      const data = await res.json();
      setRequests(data);
      setError('');
    } catch {
      setError(`Cannot reach backend at ${BASE_URL}`);
    } finally {
      setRefreshing(false);
    }
  }

  useEffect(() => {
    if (!user) return;
    loadRequests();
    const timer = setInterval(loadRequests, 5000);
    return () => clearInterval(timer);
  }, [user]);

  async function handleAuth() {
    setAuthError('');
    const endpoint = isRegister ? '/register' : '/login';
    const payload = isRegister
      ? authForm
      : { email: authForm.email.trim(), password: authForm.password };

    try {
      const res = await fetch(`${AUTH_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      await AsyncStorage.setItem('user', JSON.stringify(data));
      setUser(data);
      await hydrateProfile(data);
      setActiveTab('HOME');
      setFilterTab('ACTIVE');
      setSearchQuery('');
      setEditingId(null);
      setAuthForm({ fullName: '', email: '', password: '', role: 'CUSTOMER' });
    } catch {
      setAuthError(`Cannot reach backend at ${BASE_URL}. Check Wi-Fi and Spring Boot.`);
    }
  }

  function handleGoogleLoginPress() {
    Alert.alert(
      'Google Login Ready',
      'Backend POST /api/auth/google is ready. Add your Google OAuth Client ID using expo-auth-session to activate live sign-in.'
    );
  }

  async function handleLogout() {
    await AsyncStorage.removeItem('user');
    setUser(null);
    setProfile(EMPTY_PROFILE);
    setSelectedOrderId(null);
    setRequestModalVisible(false);
    setEditingId(null);
    setFeeDrafts({});
    setBillDrafts({});
    setOtpDrafts({});
    setItems([createEmptyItem()]);
    setForm(EMPTY_FORM);
  }

  async function saveProfileDetails() {
    if (!user) return;
    await AsyncStorage.setItem(`profile_${user.id}`, JSON.stringify(profile));
    try {
      const res = await fetch(`${AUTH_URL}/${user.id}/profile`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile),
      });
      if (res.ok) {
        const updatedUser = await res.json();
        setUser(updatedUser);
        await AsyncStorage.setItem('user', JSON.stringify(updatedUser));
        Alert.alert('Saved', 'Profile saved to MySQL.');
        return;
      }
    } catch {
      // Fallback already stored in AsyncStorage
    }
    Alert.alert('Saved Locally', 'Profile saved on device (check backend connection for MySQL sync).');
  }

  function addItemRow() {
    setItems((prev) => [...prev, createEmptyItem()]);
  }

  function updateItemRow(id, field, value) {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, [field]: value } : it)));
  }

  function removeItemRow(id) {
    setItems((prev) => (prev.length === 1 ? prev : prev.filter((it) => it.id !== id)));
  }

  function openNewRequestModal(preferredStore = '') {
    setEditingId(null);
    setItems([createEmptyItem()]);
    setForm({
      ...EMPTY_FORM,
      preferredStore,
      deliveryAddress: profile.address,
      phoneNumber: profile.phone,
      paymentMethod: profile.preferredPayment || 'COD',
      notes: profile.deliveryNotes || '',
    });
    setRequestModalVisible(true);
  }

  function startEdit(r) {
    setSelectedOrderId(null);
    setEditingId(r.id);
    setItems(parseItems(r.itemName, r.quantity));
    setForm({
      budget: String(r.budget ?? ''),
      preferredStore: r.preferredStore || '',
      deliveryAddress: r.deliveryAddress || '',
      phoneNumber: r.phoneNumber || '',
      paymentMethod: r.paymentMethod || 'COD',
      scheduledTime: r.scheduledTime || 'Deliver Now',
      notes: r.notes || '',
    });
    setRequestModalVisible(true);
  }

  async function handleSaveRequest() {
    const validItems = items.filter((it) => it.name.trim().length > 0);
    if (validItems.length === 0) {
      Alert.alert('Missing items', 'Please add at least one item to your shopping list.');
      return;
    }
    if (!form.budget.trim() || !form.deliveryAddress.trim() || !form.phoneNumber.trim()) {
      Alert.alert('Missing details', 'Please fill in Budget, Address, and Phone Number.');
      return;
    }

    const totalQty = validItems.reduce(
      (sum, it) => sum + Math.max(1, parseInt(it.qty, 10) || 1),
      0
    );
    const packedItemName = serializeItems(validItems);

    try {
      const url = editingId ? `${API_URL}/${editingId}` : API_URL;
      const method = editingId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          itemName: packedItemName,
          quantity: totalQty,
          budget: Number(form.budget),
          preferredStore: form.preferredStore.trim(),
          deliveryAddress: form.deliveryAddress.trim(),
          phoneNumber: form.phoneNumber.trim(),
          paymentMethod: form.paymentMethod,
          scheduledTime: form.scheduledTime || 'Deliver Now',
          notes: form.notes.trim(),
          customerId: user.id,
          customerName: user.fullName,
          deliveryFee: 0,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        Alert.alert('Error', data.error || 'Failed to save request.');
        return;
      }

      setRequestModalVisible(false);
      setEditingId(null);
      setItems([createEmptyItem()]);
      setForm(EMPTY_FORM);
      setFilterTab('ACTIVE');
      setActiveTab('ORDERS');
      loadRequests();
    } catch {
      Alert.alert('Error', 'Network error while saving request.');
    }
  }

  async function reorderOrder(id) {
    try {
      const res = await fetch(`${API_URL}/${id}/reorder`, { method: 'POST' });
      if (!res.ok) {
        Alert.alert('Error', 'Could not reorder this item list.');
        return;
      }
      const created = await res.json();
      setSelectedOrderId(created.id);
      setFilterTab('ACTIVE');
      loadRequests();
    } catch {
      Alert.alert('Error', 'Network error while reordering.');
    }
  }

  async function acceptOrder(id) {
    if (!profile.phone.trim()) {
      Alert.alert('Phone number needed', 'Save your phone number in the Profile tab first.');
      setActiveTab('PROFILE');
      return;
    }

    const raw = feeDrafts[id];
    const fee = raw === undefined || raw === '' ? 300 : Number(raw);
    if (Number.isNaN(fee) || fee < 0) {
      Alert.alert('Invalid fee', 'Please enter a valid delivery fee.');
      return;
    }
    try {
      const res = await fetch(`${API_URL}/${id}/accept`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopperId: user.id,
          shopperName: user.fullName,
          shopperPhone: profile.phone.trim(),
          deliveryFee: fee,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        Alert.alert('Error', data.error || 'Could not accept order.');
        return;
      }
      setSelectedOrderId(id);
      loadRequests();
    } catch {
      Alert.alert('Error', 'Network error while accepting order.');
    }
  }

  async function saveDeliveryFee(id) {
    const raw = feeDrafts[id];
    const fee = Number(raw);
    if (raw === undefined || raw === '' || Number.isNaN(fee) || fee < 0) {
      Alert.alert('Invalid fee', 'Please enter a valid delivery fee.');
      return;
    }
    const res = await fetch(`${API_URL}/${id}/delivery-fee`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deliveryFee: fee }),
    });
    if (res.ok) {
      Alert.alert('Saved', `Delivery fee updated to LKR ${fee}`);
      loadRequests();
    }
  }

  async function saveActualBill(id) {
    const raw = billDrafts[id];
    const amount = Number(raw);
    if (raw === undefined || raw === '' || Number.isNaN(amount) || amount < 0) {
      Alert.alert('Invalid amount', 'Enter the exact receipt bill total.');
      return;
    }
    const res = await fetch(`${API_URL}/${id}/bill`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actualBillAmount: amount }),
    });
    if (res.ok) {
      Alert.alert('Saved', `Actual bill total updated to LKR ${amount.toFixed(2)}`);
      loadRequests();
    }
  }

  async function toggleItemState(order, itemName) {
    const current = safeParseJson(order.checkedItems);
    const prevState = current[itemName] || 'TODO';
    const nextState = prevState === 'TODO' ? 'BOUGHT' : prevState === 'BOUGHT' ? 'OOS' : 'TODO';
    const updated = { ...current, [itemName]: nextState };

    await fetch(`${API_URL}/${order.id}/items-progress`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checkedItems: JSON.stringify(updated) }),
    });
    loadRequests();
  }

  async function sendQuickNote(orderId, note) {
    await fetch(`${API_URL}/${orderId}/note`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ riderNote: note }),
    });
    loadRequests();
  }

  async function attachReceipt(orderId, source) {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permission needed', 'Allow access to attach a receipt photo.');
        return;
      }

      const pickerFn =
        source === 'camera'
          ? ImagePicker.launchCameraAsync
          : ImagePicker.launchImageLibraryAsync;

      const result = await pickerFn({
        mediaTypes: ['images'],
        quality: 0.4,
        base64: true,
      });

      if (result.canceled || !result.assets?.[0]?.base64) return;

      const asset = result.assets[0];
      const dataUrl = `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`;

      setUploadingReceipt(true);
      const res = await fetch(`${API_URL}/${orderId}/receipt`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiptImage: dataUrl }),
      });
      if (res.ok) {
        Alert.alert('Bill Attached', 'Customer can now inspect the receipt photo.');
        loadRequests();
      }
    } catch {
      Alert.alert('Error', 'Could not upload bill photo.');
    } finally {
      setUploadingReceipt(false);
    }
  }

  async function updateStatus(id, status) {
    await fetch(`${API_URL}/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    loadRequests();
  }

  async function confirmDeliveryWithOtp(id) {
    const otp = String(otpDrafts[id] || '').trim();
    if (otp.length !== 4) {
      Alert.alert('PIN required', "Ask the customer for their 4-digit delivery PIN.");
      return;
    }
    const res = await fetch(`${API_URL}/${id}/deliver`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ otp }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      Alert.alert('Invalid PIN', data.error || 'Could not confirm delivery.');
      return;
    }
    Alert.alert('Delivered', 'Order completed successfully.');
    loadRequests();
  }

  async function confirmCancel(id, reason) {
    const res = await fetch(`${API_URL}/${id}/cancel`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason }),
    });
    setCancelModalOrderId(null);
    if (res.ok) {
      loadRequests();
    } else {
      const data = await res.json().catch(() => ({}));
      Alert.alert('Error', data.error || 'Could not cancel order.');
    }
  }

  async function submitRating(id, target, rating) {
    const res = await fetch(`${API_URL}/${id}/rate`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target, rating }),
    });
    if (res.ok) {
      Alert.alert('Thanks!', `Rated ${rating} star(s).`);
      loadRequests();
    }
  }

  function callPhone(phone) {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`).catch(() =>
      Alert.alert('Error', 'Could not open the phone dialer.')
    );
  }

  function openWhatsApp(phone, itemName) {
    const waNumber = formatWhatsAppNumber(phone);
    if (!waNumber) return;
    const msg = encodeURIComponent(`Hi, regarding Shopping Assistance order: ${itemName}`);
    Linking.openURL(`https://wa.me/${waNumber}?text=${msg}`).catch(() =>
      Alert.alert('Error', 'Could not open WhatsApp.')
    );
  }

  function openMap(address) {
    if (!address) return;
    const query = encodeURIComponent(address);
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`).catch(() =>
      Alert.alert('Error', 'Could not open Google Maps.')
    );
  }

  function Badge({ status }) {
    const c = BADGE_COLORS[status] || BADGE_COLORS.PENDING;
    return (
      <View style={[styles.badge, { backgroundColor: c.bg }]}>
        <Text style={[styles.badgeText, { color: c.text }]}>{status}</Text>
      </View>
    );
  }

  function renderItemChips(r, maxItems = 3) {
    const list = parseItems(r.itemName, r.quantity);
    const shown = list.slice(0, maxItems);
    const extra = list.length - shown.length;
    return (
      <View style={styles.chipWrap}>
        {shown.map((it) => (
          <View key={it.id} style={styles.itemChip}>
            <Text style={styles.itemChipText}>
              {it.qty}x {it.name}
            </Text>
          </View>
        ))}
        {extra > 0 && (
          <View style={[styles.itemChip, styles.itemChipMore]}>
            <Text style={[styles.itemChipText, { color: '#2e586a' }]}>+{extra} more</Text>
          </View>
        )}
      </View>
    );
  }

  if (booting) {
    return (
      <SafeAreaView style={[styles.safe, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#2e586a" />
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor="#2e586a" />
        <ScrollView contentContainerStyle={styles.authContainer}>
          <View style={styles.authBrand}>
            <Text style={styles.authLogo}>🛍️</Text>
            <Text style={styles.title}>Shopping Assistance</Text>
            <Text style={styles.subtitle}>
              {isRegister
                ? 'Create your account to shop or earn'
                : 'Fast local personal shopping & delivery'}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{isRegister ? 'Create Account' : 'Sign In'}</Text>
            {authError ? <Text style={styles.errorBox}>{authError}</Text> : null}

            <TouchableOpacity style={styles.googleBtn} onPress={handleGoogleLoginPress}>
              <Text style={styles.googleBadge}>G</Text>
              <Text style={styles.googleBtnText}>Continue with Google</Text>
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>or with email</Text>
              <View style={styles.dividerLine} />
            </View>

            {isRegister && (
              <>
                <Text style={styles.label}>Full Name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Fazyy"
                  value={authForm.fullName}
                  onChangeText={(v) => setAuthForm({ ...authForm, fullName: v })}
                />

                <Text style={styles.label}>I want to join as</Text>
                <View style={styles.row}>
                  {['CUSTOMER', 'SHOPPER'].map((role) => (
                    <TouchableOpacity
                      key={role}
                      style={[
                        styles.roleBtn,
                        authForm.role === role && styles.roleBtnActive,
                      ]}
                      onPress={() => setAuthForm({ ...authForm, role })}
                    >
                      <Text
                        style={[
                          styles.roleBtnText,
                          authForm.role === role && styles.roleBtnTextActive,
                        ]}
                      >
                        {role === 'CUSTOMER' ? 'Customer' : 'Shopper / Rider'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <Text style={styles.label}>Email</Text>
            <TextInput
              style={styles.input}
              placeholder="you@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={authForm.email}
              onChangeText={(v) => setAuthForm({ ...authForm, email: v })}
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="At least 6 characters"
              secureTextEntry
              value={authForm.password}
              onChangeText={(v) => setAuthForm({ ...authForm, password: v })}
            />

            <TouchableOpacity style={styles.primaryBtn} onPress={handleAuth}>
              <Text style={styles.primaryBtnText}>
                {isRegister ? 'Create Account' : 'Login'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                setAuthError('');
                setIsRegister(!isRegister);
              }}
              style={styles.switchLink}
            >
              <Text style={styles.linkText}>
                {isRegister
                  ? 'Already have an account? Login'
                  : "Don't have an account? Register"}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const myCustomerRequests = requests.filter(
    (r) => r.customerId === user.id || (!r.customerId && r.customerName === user.fullName)
  );
  const availableRequests = requests.filter((r) => r.status === 'PENDING');
  const myShopperJobs = requests.filter((r) => r.shopperId === user.id);

  const statList = user.role === 'CUSTOMER' ? myCustomerRequests : myShopperJobs;
  const activeOrders = statList.filter((r) => r.status !== 'DELIVERED' && r.status !== 'CANCELLED');
  const deliveredOrders = statList.filter((r) => r.status === 'DELIVERED');
  const pastOrders = statList.filter((r) => r.status === 'DELIVERED' || r.status === 'CANCELLED');

  const todayEarnings = deliveredOrders
    .filter((r) => isSameDay(r.createdAt))
    .reduce((sum, r) => sum + Number(r.deliveryFee || 0), 0);
  const weekEarnings = deliveredOrders
    .filter((r) => isWithinDays(r.createdAt, 7))
    .reduce((sum, r) => sum + Number(r.deliveryFee || 0), 0);
  const totalEarnings = deliveredOrders.reduce((sum, r) => sum + Number(r.deliveryFee || 0), 0);

  const totalSpent = deliveredOrders.reduce(
    (sum, r) => sum + Number(r.actualBillAmount ?? r.budget ?? 0) + Number(r.deliveryFee || 0),
    0
  );

  const receivedRatings = deliveredOrders
    .map((r) => (user.role === 'SHOPPER' ? r.riderRating : r.customerRating))
    .filter((v) => typeof v === 'number' && v >= 1);
  const avgRating =
    receivedRatings.length > 0
      ? (receivedRatings.reduce((a, b) => a + b, 0) / receivedRatings.length).toFixed(1)
      : 'New';

  const matchesSearch = (r) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return [r.itemName, r.customerName, r.preferredStore, r.deliveryAddress]
      .filter(Boolean)
      .some((field) => field.toLowerCase().includes(q));
  };

  const filterByTab = (list) => {
    if (filterTab === 'ACTIVE') return activeOrders;
    if (filterTab === 'PAST') return pastOrders;
    return list;
  };

  const displayedOrders = filterByTab(statList).filter(matchesSearch);
  const selectedOrder = requests.find((r) => r.id === selectedOrderId) || null;

  const renderOrderCard = (r, isJobOffer = false) => {
    const fee = Number(r.deliveryFee || 0);
    const bill = r.actualBillAmount != null ? Number(r.actualBillAmount) : Number(r.budget || 0);
    const estTotal = bill + fee;

    return (
      <TouchableOpacity
        key={r.id}
        activeOpacity={0.85}
        style={styles.orderCard}
        onPress={() => setSelectedOrderId(r.id)}
      >
        <View style={styles.orderHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.orderTitle}>
              Order #{r.id} • {parseItems(r.itemName, r.quantity).length} item(s)
            </Text>
            <Text style={styles.orderMeta}>
              {r.preferredStore ? `🏪 ${r.preferredStore}` : '🏪 Any Store'} •{' '}
              {r.scheduledTime || 'Deliver Now'}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Badge status={r.status} />
            {r.receiptImage ? <Text style={styles.billTag}>🧾 Bill</Text> : null}
          </View>
        </View>

        {renderItemChips(r, 3)}

        {r.riderNote && r.status !== 'DELIVERED' && r.status !== 'CANCELLED' ? (
          <Text style={styles.noteBanner}>🛵 {r.riderNote}</Text>
        ) : null}

        {r.deliveryAddress ? (
          <Text style={styles.orderAddr} numberOfLines={1}>
            📍 {r.deliveryAddress}
          </Text>
        ) : null}

        <View style={styles.moneyStrip}>
          <View>
            <Text style={styles.moneyLabel}>
              {r.actualBillAmount != null ? 'Actual Bill' : 'Item Budget'}
            </Text>
            <Text style={styles.moneyVal}>LKR {bill.toFixed(0)}</Text>
          </View>
          <View>
            <Text style={styles.moneyLabel}>Delivery Fee</Text>
            <Text style={styles.moneyVal}>{fee > 0 ? `LKR ${fee.toFixed(0)}` : 'Pending'}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.moneyLabel}>
              {r.actualBillAmount != null ? 'Final Total' : 'Est. Total'}
            </Text>
            <Text style={[styles.moneyVal, { color: '#2e586a' }]}>LKR {estTotal.toFixed(0)}</Text>
          </View>
        </View>

        {isJobOffer ? (
          <View style={styles.offerFooter}>
            <TextInput
              style={styles.feeInput}
              keyboardType="numeric"
              placeholder="Your fee (e.g. 300)"
              value={feeDrafts[r.id] !== undefined ? feeDrafts[r.id] : fee > 0 ? String(fee) : ''}
              onChangeText={(v) => setFeeDrafts({ ...feeDrafts, [r.id]: v })}
            />
            <TouchableOpacity style={styles.acceptBtn} onPress={() => acceptOrder(r.id)}>
              <Text style={styles.acceptBtnText}>Accept Job</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.tapHintRow}>
            <Text style={styles.tapHintText}>Tap to view checklist, bill & tracker →</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#2e586a" />

      <View style={styles.heroHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.heroGreeting}>
            Hi, {user.fullName} {user.role === 'SHOPPER' ? '🛵' : '👋'}
          </Text>
          <Text style={styles.heroSub} numberOfLines={1}>
            {user.role === 'CUSTOMER'
              ? profile.address
                ? `📍 ${profile.addressLabel}: ${profile.address}`
                : '📍 Tap Profile to save your default address'
              : isOnline
              ? `🟢 Online • ${profile.vehicleType}${profile.vehiclePlate ? ` (${profile.vehiclePlate})` : ''}`
              : '⚪ Offline • Paused incoming orders'}
          </Text>
        </View>
        {user.role === 'SHOPPER' && (
          <Switch
            value={isOnline}
            onValueChange={setIsOnline}
            trackColor={{ false: '#64748b', true: '#22c55e' }}
            thumbColor="#fff"
          />
        )}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadRequests();
            }}
          />
        }
      >
        {error ? <Text style={styles.errorBox}>{error}</Text> : null}

        {activeTab === 'HOME' && user.role === 'CUSTOMER' && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>What do you need today?</Text>
              <View style={styles.categoryGrid}>
                {CATEGORIES.map((cat) => (
                  <TouchableOpacity
                    key={cat.key}
                    style={styles.categoryTile}
                    onPress={() => openNewRequestModal(cat.store)}
                  >
                    <Text style={styles.categoryIcon}>{cat.icon}</Text>
                    <Text style={styles.categoryLabel}>{cat.key}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={styles.ctaBtn} onPress={() => openNewRequestModal('')}>
                <Text style={styles.ctaBtnText}>+ Create Shopping List</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Active Orders ({activeOrders.length})</Text>
              <TouchableOpacity onPress={() => setActiveTab('ORDERS')}>
                <Text style={styles.linkText}>See all</Text>
              </TouchableOpacity>
            </View>

            {activeOrders.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>🛍️</Text>
                <Text style={styles.emptyTitle}>No active orders</Text>
                <Text style={styles.emptySub}>Pick a category above to start shopping.</Text>
              </View>
            ) : (
              activeOrders.slice(0, 3).map((r) => renderOrderCard(r, false))
            )}
          </>
        )}

        {activeTab === 'HOME' && user.role === 'SHOPPER' && (
          <>
            <View style={styles.earningsCard}>
              <View style={styles.earningCol}>
                <Text style={styles.earningsLabel}>Today</Text>
                <Text style={styles.earningsValueSm}>LKR {todayEarnings.toFixed(0)}</Text>
              </View>
              <View style={styles.earningCol}>
                <Text style={styles.earningsLabel}>7 Days</Text>
                <Text style={styles.earningsValueSm}>LKR {weekEarnings.toFixed(0)}</Text>
              </View>
              <View style={[styles.earningCol, { alignItems: 'flex-end' }]}>
                <Text style={styles.earningsLabel}>All Time</Text>
                <Text style={styles.earningsValueSm}>LKR {totalEarnings.toFixed(0)}</Text>
              </View>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                Incoming Requests ({isOnline ? availableRequests.length : 0})
              </Text>
            </View>

            {!isOnline ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>⏸️</Text>
                <Text style={styles.emptyTitle}>You are offline</Text>
                <Text style={styles.emptySub}>Flip the header switch to receive job offers.</Text>
              </View>
            ) : availableRequests.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>🔍</Text>
                <Text style={styles.emptyTitle}>No pending jobs right now</Text>
                <Text style={styles.emptySub}>Pull down to refresh for new requests.</Text>
              </View>
            ) : (
              availableRequests.map((r) => renderOrderCard(r, true))
            )}
          </>
        )}

        {activeTab === 'ORDERS' && (
          <>
            <TextInput
              style={styles.searchBar}
              placeholder="Search by item, store, or address..."
              value={searchQuery}
              onChangeText={setSearchQuery}
            />

            <View style={styles.tabsRow}>
              {[
                { key: 'ACTIVE', label: `Active (${activeOrders.length})` },
                { key: 'PAST', label: `Past (${pastOrders.length})` },
                { key: 'ALL', label: `All (${statList.length})` },
              ].map((t) => (
                <TouchableOpacity
                  key={t.key}
                  style={[styles.tabBtn, filterTab === t.key && styles.tabBtnActive]}
                  onPress={() => setFilterTab(t.key)}
                >
                  <Text style={[styles.tabText, filterTab === t.key && styles.tabTextActive]}>
                    {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {displayedOrders.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>📋</Text>
                <Text style={styles.emptyTitle}>No matching orders</Text>
                <Text style={styles.emptySub}>Try switching tabs or clearing your search.</Text>
              </View>
            ) : (
              displayedOrders.map((r) => renderOrderCard(r, false))
            )}
          </>
        )}

        {activeTab === 'PROFILE' && (
          <>
            <View style={styles.profileHeroCard}>
              <View style={styles.profileRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {(user.fullName || 'U').charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.profileHeroName}>{user.fullName}</Text>
                  <Text style={styles.profileHeroEmail}>{user.email}</Text>
                  <View style={styles.badgeRow}>
                    <View style={styles.rolePillLight}>
                      <Text style={styles.rolePillLightText}>
                        {user.role === 'SHOPPER' ? 'RIDER / SHOPPER' : 'CUSTOMER'}
                      </Text>
                    </View>
                    <View style={styles.ratingPill}>
                      <Text style={styles.ratingPillText}>★ {avgRating}</Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.profileStatsRow}>
                <View style={styles.profileStatBox}>
                  <Text style={styles.profileStatVal}>{activeOrders.length}</Text>
                  <Text style={styles.profileStatLabel}>Active</Text>
                </View>
                <View style={styles.profileStatBox}>
                  <Text style={styles.profileStatVal}>{deliveredOrders.length}</Text>
                  <Text style={styles.profileStatLabel}>Completed</Text>
                </View>
                <View style={styles.profileStatBox}>
                  <Text style={styles.profileStatVal}>
                    LKR {(user.role === 'SHOPPER' ? totalEarnings : totalSpent).toFixed(0)}
                  </Text>
                  <Text style={styles.profileStatLabel}>
                    {user.role === 'SHOPPER' ? 'Earned' : 'Spent'}
                  </Text>
                </View>
              </View>
            </View>

            {user.role === 'SHOPPER' ? (
              <>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Earnings Breakdown</Text>
                  <View style={styles.moneyStrip}>
                    <View>
                      <Text style={styles.moneyLabel}>Today</Text>
                      <Text style={styles.moneyVal}>LKR {todayEarnings.toFixed(0)}</Text>
                    </View>
                    <View>
                      <Text style={styles.moneyLabel}>This Week</Text>
                      <Text style={styles.moneyVal}>LKR {weekEarnings.toFixed(0)}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.moneyLabel}>All Time</Text>
                      <Text style={styles.moneyVal}>LKR {totalEarnings.toFixed(0)}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Rider Contact & Vehicle</Text>
                  <Text style={styles.label}>Phone Number</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="phone-pad"
                    placeholder="077 123 4567"
                    value={profile.phone}
                    onChangeText={(v) => setProfile({ ...profile, phone: v })}
                  />
                  <Text style={styles.label}>Vehicle Type</Text>
                  <View style={styles.row}>
                    {VEHICLE_TYPES.map((vt) => (
                      <TouchableOpacity
                        key={vt}
                        style={[
                          styles.roleBtn,
                          profile.vehicleType === vt && styles.roleBtnActive,
                        ]}
                        onPress={() => setProfile({ ...profile, vehicleType: vt })}
                      >
                        <Text
                          style={[
                            styles.roleBtnText,
                            profile.vehicleType === vt && styles.roleBtnTextActive,
                          ]}
                        >
                          {vt === 'Bike' ? '🏍 Bike' : vt === 'Tuk' ? '🛺 Tuk' : '🚗 Car'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <Text style={styles.label}>Vehicle Plate Number</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. CP BAA-1234"
                    autoCapitalize="characters"
                    value={profile.vehiclePlate}
                    onChangeText={(v) => setProfile({ ...profile, vehiclePlate: v })}
                  />
                  <Text style={styles.label}>Preferred Service Area</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="e.g. Mawanella / Peradeniya / Kandy"
                    value={profile.serviceArea}
                    onChangeText={(v) => setProfile({ ...profile, serviceArea: v })}
                  />
                  <TouchableOpacity style={styles.primaryBtn} onPress={saveProfileDetails}>
                    <Text style={styles.primaryBtnText}>Save Rider Profile</Text>
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Saved Delivery & Preferences</Text>
                <Text style={styles.label}>Address Label</Text>
                <View style={styles.row}>
                  {['Home', 'Work', 'Other'].map((lbl) => (
                    <TouchableOpacity
                      key={lbl}
                      style={[
                        styles.roleBtn,
                        profile.addressLabel === lbl && styles.roleBtnActive,
                      ]}
                      onPress={() => setProfile({ ...profile, addressLabel: lbl })}
                    >
                      <Text
                        style={[
                          styles.roleBtnText,
                          profile.addressLabel === lbl && styles.roleBtnTextActive,
                        ]}
                      >
                        {lbl}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={styles.label}>Default Address</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 42 Main Street, Kandy"
                  value={profile.address}
                  onChangeText={(v) => setProfile({ ...profile, address: v })}
                />
                <Text style={styles.label}>Phone Number</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="phone-pad"
                  placeholder="077 123 4567"
                  value={profile.phone}
                  onChangeText={(v) => setProfile({ ...profile, phone: v })}
                />
                <Text style={styles.label}>Default Delivery Notes</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Gate code, call on arrival..."
                  value={profile.deliveryNotes}
                  onChangeText={(v) => setProfile({ ...profile, deliveryNotes: v })}
                />
                <Text style={styles.label}>Preferred Payment</Text>
                <View style={styles.row}>
                  {PAYMENT_METHODS.map((pm) => (
                    <TouchableOpacity
                      key={pm}
                      style={[
                        styles.roleBtn,
                        profile.preferredPayment === pm && styles.roleBtnActive,
                      ]}
                      onPress={() => setProfile({ ...profile, preferredPayment: pm })}
                    >
                      <Text
                        style={[
                          styles.roleBtnText,
                          profile.preferredPayment === pm && styles.roleBtnTextActive,
                        ]}
                      >
                        {pm === 'COD' ? '💵 Cash on Delivery' : '💳 Card'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TouchableOpacity style={styles.primaryBtn} onPress={saveProfileDetails}>
                  <Text style={styles.primaryBtnText}>Save Profile</Text>
                </TouchableOpacity>
              </View>
            )}

            <TouchableOpacity style={styles.logoutFullBtn} onPress={handleLogout}>
              <Text style={styles.logoutFullText}>Logout</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>

      <View style={styles.bottomNav}>
        {[
          { key: 'HOME', icon: '🏠', label: 'Home' },
          { key: 'ORDERS', icon: '📋', label: user.role === 'SHOPPER' ? 'My Jobs' : 'Orders' },
          { key: 'PROFILE', icon: '👤', label: 'Profile' },
        ].map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.navItem}
              onPress={() => setActiveTab(tab.key)}
            >
              <Text style={[styles.navIcon, active && styles.navIconActive]}>{tab.icon}</Text>
              <Text style={[styles.navLabel, active && styles.navLabelActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* New / Edit Request Modal */}
      <Modal
        visible={requestModalVisible}
        animationType="slide"
        onRequestClose={() => setRequestModalVisible(false)}
      >
        <SafeAreaView style={styles.safe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editingId ? 'Edit Shopping List' : 'New Shopping List'}
            </Text>
            <TouchableOpacity onPress={() => setRequestModalVisible(false)}>
              <Text style={styles.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.container}>
            <View style={styles.card}>
              <View style={styles.sectionHeader}>
                <Text style={styles.cardTitle}>Items ({items.length})</Text>
                <TouchableOpacity style={styles.addChipBtn} onPress={addItemRow}>
                  <Text style={styles.addChipText}>+ Add Item</Text>
                </TouchableOpacity>
              </View>

              {items.map((it, idx) => (
                <View key={it.id} style={styles.multiItemRow}>
                  <TextInput
                    style={[styles.input, { flex: 1, marginRight: 6 }]}
                    placeholder={`Item #${idx + 1} (e.g. Fresh Milk)`}
                    value={it.name}
                    onChangeText={(v) => updateItemRow(it.id, 'name', v)}
                  />
                  <TextInput
                    style={[styles.input, { width: 56, textAlign: 'center', marginRight: 6 }]}
                    keyboardType="numeric"
                    placeholder="Qty"
                    value={it.qty}
                    onChangeText={(v) => updateItemRow(it.id, 'qty', v)}
                  />
                  <TouchableOpacity
                    style={styles.removeItemBtn}
                    onPress={() => removeItemRow(it.id)}
                  >
                    <Text style={styles.removeItemText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Schedule & Delivery</Text>
              <Text style={styles.label}>When do you need this?</Text>
              <View style={styles.chipWrap}>
                {SCHEDULE_SLOTS.map((slot) => (
                  <TouchableOpacity
                    key={slot}
                    style={[
                      styles.tabBtn,
                      form.scheduledTime === slot && styles.tabBtnActive,
                    ]}
                    onPress={() => setForm({ ...form, scheduledTime: slot })}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        form.scheduledTime === slot && styles.tabTextActive,
                      ]}
                    >
                      {slot}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Total Item Budget (LKR)</Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                placeholder="e.g. 4500"
                value={form.budget}
                onChangeText={(v) => setForm({ ...form, budget: v })}
              />

              <Text style={styles.label}>Preferred Store (Optional)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Keells Kandy"
                value={form.preferredStore}
                onChangeText={(v) => setForm({ ...form, preferredStore: v })}
              />

              <Text style={styles.label}>Delivery Address</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 42 Main Street, Kandy"
                value={form.deliveryAddress}
                onChangeText={(v) => setForm({ ...form, deliveryAddress: v })}
              />

              <Text style={styles.label}>Phone Number</Text>
              <TextInput
                style={styles.input}
                keyboardType="phone-pad"
                placeholder="077 123 4567"
                value={form.phoneNumber}
                onChangeText={(v) => setForm({ ...form, phoneNumber: v })}
              />

              <Text style={styles.label}>Notes for Shopper</Text>
              <TextInput
                style={styles.input}
                placeholder="Preferred brands, substitutions, gate instructions..."
                value={form.notes}
                onChangeText={(v) => setForm({ ...form, notes: v })}
              />

              <TouchableOpacity style={styles.primaryBtn} onPress={handleSaveRequest}>
                <Text style={styles.primaryBtnText}>
                  {editingId ? 'Save Changes' : 'Post Request'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Order Details Modal */}
      <Modal
        visible={!!selectedOrder}
        animationType="slide"
        onRequestClose={() => setSelectedOrderId(null)}
      >
        {selectedOrder && (
          <SafeAreaView style={styles.safe}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Order #{selectedOrder.id}</Text>
              <TouchableOpacity onPress={() => setSelectedOrderId(null)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.container}>
              <View style={styles.card}>
                <View style={styles.orderHeader}>
                  <Text style={styles.cardTitle}>Live Status</Text>
                  <Badge status={selectedOrder.status} />
                </View>
                <ProgressTracker status={selectedOrder.status} />
                {selectedOrder.riderNote ? (
                  <Text style={[styles.noteBanner, { marginTop: 10 }]}>
                    🛵 Update: {selectedOrder.riderNote}
                  </Text>
                ) : null}
                {selectedOrder.cancelReason ? (
                  <Text style={[styles.errorBox, { marginTop: 10, marginBottom: 0 }]}>
                    Reason: {selectedOrder.cancelReason}
                  </Text>
                ) : null}

                {user.role === 'CUSTOMER' &&
                  selectedOrder.deliveryOtp &&
                  selectedOrder.status !== 'DELIVERED' &&
                  selectedOrder.status !== 'CANCELLED' && (
                    <View style={styles.otpBox}>
                      <Text style={styles.otpLabel}>Share this PIN with your rider at delivery</Text>
                      <Text style={styles.otpCode}>{selectedOrder.deliveryOtp}</Text>
                    </View>
                  )}
              </View>

              {/* Item-by-Item Live Checklist */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  Shopping Checklist ({parseItems(selectedOrder.itemName, selectedOrder.quantity).length} items)
                </Text>
                {(() => {
                  const checkedMap = safeParseJson(selectedOrder.checkedItems);
                  const canCheck =
                    user.role === 'SHOPPER' &&
                    selectedOrder.shopperId === user.id &&
                    selectedOrder.status !== 'DELIVERED' &&
                    selectedOrder.status !== 'CANCELLED';
                  return parseItems(selectedOrder.itemName, selectedOrder.quantity).map((it) => {
                    const state = checkedMap[it.name] || 'TODO';
                    const icon = state === 'BOUGHT' ? '✅' : state === 'OOS' ? '❌' : '⬜';
                    return (
                      <TouchableOpacity
                        key={it.id}
                        disabled={!canCheck}
                        onPress={() => toggleItemState(selectedOrder, it.name)}
                        style={styles.checkRow}
                      >
                        <Text style={{ fontSize: 16, marginRight: 8 }}>{icon}</Text>
                        <Text style={styles.checkQty}>{it.qty}x</Text>
                        <Text
                          style={[
                            styles.checkName,
                            state === 'BOUGHT' && { textDecorationLine: 'line-through', color: '#64748b' },
                            state === 'OOS' && { color: '#b91c1c' },
                          ]}
                        >
                          {it.name} {state === 'OOS' ? '(Out of Stock)' : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  });
                })()}
                {user.role === 'SHOPPER' && selectedOrder.shopperId === user.id && (
                  <Text style={[styles.orderMeta, { marginTop: 6 }]}>
                    Tap an item to cycle: ⬜ To Buy → ✅ Bought → ❌ Out of Stock
                  </Text>
                )}
              </View>

              {/* Receipt & Actual Bill Total */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>🧾 Purchase Bill & Final COD Total</Text>
                {selectedOrder.receiptImage ? (
                  <TouchableOpacity
                    activeOpacity={0.9}
                    onPress={() => setBillPreviewUri(selectedOrder.receiptImage)}
                  >
                    <Image
                      source={{ uri: selectedOrder.receiptImage }}
                      style={styles.receiptThumb}
                      resizeMode="cover"
                    />
                    <Text style={styles.tapBillHint}>Tap photo to view full screen</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={styles.orderMeta}>No bill photo uploaded yet.</Text>
                )}

                {user.role === 'SHOPPER' &&
                  selectedOrder.shopperId === user.id &&
                  selectedOrder.status !== 'DELIVERED' &&
                  selectedOrder.status !== 'CANCELLED' && (
                    <>
                      <View style={[styles.row, { marginTop: 10, gap: 8 }]}>
                        <TouchableOpacity
                          style={[styles.secondaryBtn, { flex: 1 }]}
                          disabled={uploadingReceipt}
                          onPress={() => attachReceipt(selectedOrder.id, 'camera')}
                        >
                          <Text style={styles.secondaryBtnText}>
                            {uploadingReceipt ? 'Uploading...' : '📷 Take Photo'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]}
                          disabled={uploadingReceipt}
                          onPress={() => attachReceipt(selectedOrder.id, 'gallery')}
                        >
                          <Text style={styles.primaryBtnText}>
                            {uploadingReceipt ? 'Uploading...' : '🖼 Gallery'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.feeEditRow}>
                        <TextInput
                          style={[styles.input, { flex: 1, marginRight: 8 }]}
                          keyboardType="numeric"
                          placeholder="Actual bill total (LKR)"
                          value={
                            billDrafts[selectedOrder.id] !== undefined
                              ? billDrafts[selectedOrder.id]
                              : selectedOrder.actualBillAmount != null
                              ? String(selectedOrder.actualBillAmount)
                              : ''
                          }
                          onChangeText={(v) =>
                            setBillDrafts({ ...billDrafts, [selectedOrder.id]: v })
                          }
                        />
                        <TouchableOpacity
                          style={styles.acceptBtn}
                          onPress={() => saveActualBill(selectedOrder.id)}
                        >
                          <Text style={styles.acceptBtnText}>Save Bill</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  )}

                <View style={styles.moneyStrip}>
                  <View>
                    <Text style={styles.moneyLabel}>
                      {selectedOrder.actualBillAmount != null ? 'Actual Bill' : 'Est. Budget'}
                    </Text>
                    <Text style={styles.moneyVal}>
                      LKR{' '}
                      {Number(selectedOrder.actualBillAmount ?? selectedOrder.budget ?? 0).toFixed(2)}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.moneyLabel}>Delivery Fee</Text>
                    <Text style={styles.moneyVal}>
                      {selectedOrder.deliveryFee > 0
                        ? `LKR ${Number(selectedOrder.deliveryFee).toFixed(2)}`
                        : 'Pending'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.moneyLabel}>Total COD</Text>
                    <Text style={[styles.moneyVal, { color: '#2e586a' }]}>
                      LKR{' '}
                      {(
                        Number(selectedOrder.actualBillAmount ?? selectedOrder.budget ?? 0) +
                        Number(selectedOrder.deliveryFee || 0)
                      ).toFixed(2)}
                    </Text>
                  </View>
                </View>

                {user.role === 'SHOPPER' &&
                  selectedOrder.shopperId === user.id &&
                  selectedOrder.status !== 'DELIVERED' &&
                  selectedOrder.status !== 'CANCELLED' && (
                    <View style={styles.feeEditRow}>
                      <TextInput
                        style={[styles.input, { flex: 1, marginRight: 8 }]}
                        keyboardType="numeric"
                        placeholder="Update delivery fee (LKR)"
                        value={
                          feeDrafts[selectedOrder.id] !== undefined
                            ? feeDrafts[selectedOrder.id]
                            : selectedOrder.deliveryFee > 0
                            ? String(selectedOrder.deliveryFee)
                            : ''
                        }
                        onChangeText={(v) =>
                          setFeeDrafts({ ...feeDrafts, [selectedOrder.id]: v })
                        }
                      />
                      <TouchableOpacity
                        style={styles.acceptBtn}
                        onPress={() => saveDeliveryFee(selectedOrder.id)}
                      >
                        <Text style={styles.acceptBtnText}>Save Fee</Text>
                      </TouchableOpacity>
                    </View>
                  )}
              </View>

              {/* Contact & Map */}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Contact & Location</Text>
                <Text style={styles.orderMeta}>
                  👤 {user.role === 'CUSTOMER' ? 'Rider' : 'Customer'}:{' '}
                  {user.role === 'CUSTOMER'
                    ? selectedOrder.shopperName || 'Waiting for rider...'
                    : selectedOrder.customerName}
                </Text>
                {selectedOrder.deliveryAddress ? (
                  <Text style={[styles.orderMeta, { marginTop: 4 }]}>
                    📍 {selectedOrder.deliveryAddress}
                  </Text>
                ) : null}

                {(() => {
                  const targetPhone =
                    user.role === 'CUSTOMER'
                      ? selectedOrder.shopperPhone
                      : selectedOrder.phoneNumber;
                  const targetLabel = user.role === 'CUSTOMER' ? 'Rider' : 'Customer';
                  return (
                    <View style={styles.contactRow}>
                      {targetPhone ? (
                        <>
                          <TouchableOpacity
                            style={styles.callBtn}
                            onPress={() => callPhone(targetPhone)}
                          >
                            <Text style={styles.callBtnText}>Call {targetLabel}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.waBtn}
                            onPress={() => openWhatsApp(targetPhone, selectedOrder.itemName)}
                          >
                            <Text style={styles.waBtnText}>WhatsApp</Text>
                          </TouchableOpacity>
                        </>
                      ) : null}
                      {selectedOrder.deliveryAddress ? (
                        <TouchableOpacity
                          style={styles.mapBtn}
                          onPress={() => openMap(selectedOrder.deliveryAddress)}
                        >
                          <Text style={styles.mapBtnText}>Open Map</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  );
                })()}
              </View>

              {/* Rider Controls */}
              {user.role === 'SHOPPER' &&
                selectedOrder.shopperId === user.id &&
                selectedOrder.status !== 'DELIVERED' &&
                selectedOrder.status !== 'CANCELLED' && (
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>Quick Status Notes</Text>
                    <View style={styles.chipWrap}>
                      {QUICK_NOTES.map((n) => (
                        <TouchableOpacity
                          key={n}
                          style={[
                            styles.tabBtn,
                            selectedOrder.riderNote === n && styles.tabBtnActive,
                          ]}
                          onPress={() => sendQuickNote(selectedOrder.id, n)}
                        >
                          <Text
                            style={[
                              styles.tabText,
                              selectedOrder.riderNote === n && styles.tabTextActive,
                            ]}
                          >
                            {n}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={[styles.label, { marginTop: 12 }]}>Job Stage</Text>
                    <View style={styles.statusRow}>
                      {['ACCEPTED', 'SHOPPING'].map((s) => (
                        <TouchableOpacity
                          key={s}
                          style={[
                            styles.statusBtn,
                            selectedOrder.status === s && styles.statusBtnActive,
                          ]}
                          onPress={() => updateStatus(selectedOrder.id, s)}
                        >
                          <Text
                            style={[
                              styles.statusBtnText,
                              selectedOrder.status === s && styles.statusBtnTextActive,
                            ]}
                          >
                            {s}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={[styles.label, { marginTop: 12 }]}>Complete Delivery (4-Digit PIN)</Text>
                    <View style={styles.feeEditRow}>
                      <TextInput
                        style={[styles.input, { flex: 1, marginRight: 8, textAlign: 'center', letterSpacing: 4, fontWeight: '800' }]}
                        keyboardType="numeric"
                        maxLength={4}
                        placeholder="0000"
                        value={otpDrafts[selectedOrder.id] || ''}
                        onChangeText={(v) => setOtpDrafts({ ...otpDrafts, [selectedOrder.id]: v })}
                      />
                      <TouchableOpacity
                        style={styles.acceptBtn}
                        onPress={() => confirmDeliveryWithOtp(selectedOrder.id)}
                      >
                        <Text style={styles.acceptBtnText}>Mark Delivered</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                )}

              {/* Ratings after Delivery */}
              {selectedOrder.status === 'DELIVERED' && (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>
                    {user.role === 'CUSTOMER' ? 'Rate Your Rider' : 'Rate Customer'}
                  </Text>
                  <View style={styles.starRow}>
                    {[1, 2, 3, 4, 5].map((star) => {
                      const currentRating =
                        user.role === 'CUSTOMER'
                          ? selectedOrder.riderRating || 0
                          : selectedOrder.customerRating || 0;
                      return (
                        <TouchableOpacity
                          key={star}
                          onPress={() =>
                            submitRating(
                              selectedOrder.id,
                              user.role === 'CUSTOMER' ? 'RIDER' : 'CUSTOMER',
                              star
                            )
                          }
                        >
                          <Text style={[styles.starIcon, { opacity: star <= currentRating ? 1 : 0.3 }]}>
                            ⭐
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}

              {/* Reorder Button for Customers */}
              {user.role === 'CUSTOMER' &&
                (selectedOrder.status === 'DELIVERED' || selectedOrder.status === 'CANCELLED') && (
                  <TouchableOpacity
                    style={styles.primaryBtn}
                    onPress={() => reorderOrder(selectedOrder.id)}
                  >
                    <Text style={styles.primaryBtnText}>🔁 Reorder Same List</Text>
                  </TouchableOpacity>
                )}

              {/* Edit / Cancel Actions */}
              {selectedOrder.status !== 'DELIVERED' && selectedOrder.status !== 'CANCELLED' && (
                <View style={[styles.row, { marginTop: 8 }]}>
                  {user.role === 'CUSTOMER' && selectedOrder.status === 'PENDING' && (
                    <TouchableOpacity
                      style={[styles.secondaryBtn, { flex: 1, marginRight: 6 }]}
                      onPress={() => startEdit(selectedOrder)}
                    >
                      <Text style={styles.secondaryBtnText}>Edit List</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={[styles.dangerBtn, { flex: 1 }]}
                    onPress={() => setCancelModalOrderId(selectedOrder.id)}
                  >
                    <Text style={styles.dangerBtnText}>Cancel Order</Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>

      {/* Cancel Reason Modal */}
      <Modal
        visible={!!cancelModalOrderId}
        transparent
        animationType="fade"
        onRequestClose={() => setCancelModalOrderId(null)}
      >
        <View style={styles.reasonOverlay}>
          <View style={styles.reasonCard}>
            <Text style={styles.cardTitle}>Select Cancellation Reason</Text>
            {CANCEL_REASONS.map((reason) => (
              <TouchableOpacity
                key={reason}
                style={styles.reasonOption}
                onPress={() => confirmCancel(cancelModalOrderId, reason)}
              >
                <Text style={styles.reasonOptionText}>{reason}</Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              style={[styles.secondaryBtn, { marginTop: 8 }]}
              onPress={() => setCancelModalOrderId(null)}
            >
              <Text style={styles.secondaryBtnText}>Keep Order</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Fullscreen Bill Preview */}
      <Modal
        visible={!!billPreviewUri}
        transparent
        animationType="fade"
        onRequestClose={() => setBillPreviewUri(null)}
      >
        <View style={styles.fullscreenOverlay}>
          <TouchableOpacity
            style={styles.fullscreenClose}
            onPress={() => setBillPreviewUri(null)}
          >
            <Text style={styles.fullscreenCloseText}>✕ Close</Text>
          </TouchableOpacity>
          {billPreviewUri && (
            <Image
              source={{ uri: billPreviewUri }}
              style={styles.fullscreenImage}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f1f5f9' },
  authContainer: { flexGrow: 1, justifyContent: 'center', padding: 18 },
  authBrand: { alignItems: 'center', marginBottom: 18 },
  authLogo: { fontSize: 44, marginBottom: 6 },
  title: { fontSize: 26, fontWeight: '800', color: '#0f172a', textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#64748b', textAlign: 'center', marginTop: 4 },

  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingVertical: 11,
    marginBottom: 12,
    gap: 8,
  },
  googleBadge: { fontSize: 16, fontWeight: '800', color: '#2e586a' },
  googleBtnText: { fontSize: 14, fontWeight: '700', color: '#0f172a' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#e2e8f0' },
  dividerText: { fontSize: 12, color: '#94a3b8', marginHorizontal: 10 },

  heroHeader: {
    backgroundColor: '#2e586a',
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroGreeting: { fontSize: 20, fontWeight: '800', color: '#fff' },
  heroSub: { fontSize: 12, color: '#cbd5e1', marginTop: 2 },

  container: { padding: 14, paddingBottom: 32 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#0f172a', marginBottom: 10 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#0f172a' },

  categoryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  categoryTile: {
    width: '31%',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  categoryIcon: { fontSize: 22, marginBottom: 4 },
  categoryLabel: { fontSize: 12, fontWeight: '600', color: '#334155' },

  ctaBtn: {
    backgroundColor: '#2e586a',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  ctaBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },

  earningsCard: {
    backgroundColor: '#2e586a',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  earningCol: { flex: 1 },
  earningsLabel: { fontSize: 11, color: '#cbd5e1', fontWeight: '600' },
  earningsValueSm: { fontSize: 16, color: '#fff', fontWeight: '800', marginTop: 2 },

  orderCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  orderTitle: { fontSize: 15, fontWeight: '800', color: '#0f172a' },
  orderMeta: { fontSize: 12, color: '#64748b', marginTop: 2 },
  orderAddr: { fontSize: 12, color: '#334155', marginTop: 6 },
  billTag: { fontSize: 11, fontWeight: '700', color: '#16a34a' },
  noteBanner: {
    backgroundColor: '#e0f2fe',
    color: '#0c4a6e',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '600',
    marginTop: 6,
  },

  otpBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  otpLabel: { fontSize: 12, color: '#166534', fontWeight: '600' },
  otpCode: { fontSize: 28, fontWeight: '900', color: '#14532d', letterSpacing: 6, marginTop: 2 },

  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  itemChip: { backgroundColor: '#f1f5f9', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  itemChipMore: { backgroundColor: '#e0f2fe' },
  itemChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },

  moneyStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
  },
  moneyLabel: { fontSize: 11, color: '#64748b' },
  moneyVal: { fontSize: 13, fontWeight: '700', color: '#0f172a', marginTop: 2 },

  offerFooter: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 },
  feeInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#fff',
  },
  acceptBtn: {
    backgroundColor: '#16a34a',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  acceptBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  tapHintRow: { marginTop: 8, alignItems: 'flex-end' },
  tapHintText: { fontSize: 11, color: '#2e586a', fontWeight: '600' },

  searchBar: {
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 10,
  },
  tabsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tabBtn: {
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#e2e8f0',
  },
  tabBtnActive: { backgroundColor: '#2e586a' },
  tabText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  tabTextActive: { color: '#fff' },

  emptyCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    marginBottom: 12,
  },
  emptyIcon: { fontSize: 32, marginBottom: 6 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: '#0f172a' },
  emptySub: { fontSize: 12, color: '#64748b', textAlign: 'center', marginTop: 4 },

  profileHeroCard: {
    backgroundColor: '#2e586a',
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#fff', fontSize: 24, fontWeight: '800' },
  profileHeroName: { fontSize: 19, fontWeight: '800', color: '#fff' },
  profileHeroEmail: { fontSize: 12, color: '#cbd5e1', marginTop: 2 },
  badgeRow: { flexDirection: 'row', gap: 6, marginTop: 6 },
  rolePillLight: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  rolePillLightText: { fontSize: 10, fontWeight: '700', color: '#fff' },
  ratingPill: {
    backgroundColor: '#facc15',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  ratingPillText: { fontSize: 10, fontWeight: '800', color: '#0f172a' },
  profileStatsRow: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.18)',
  },
  profileStatBox: { flex: 1, alignItems: 'center' },
  profileStatVal: { fontSize: 15, fontWeight: '800', color: '#fff' },
  profileStatLabel: { fontSize: 11, color: '#cbd5e1', marginTop: 2 },

  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    paddingVertical: 8,
    paddingBottom: 10,
  },
  navItem: { flex: 1, alignItems: 'center' },
  navIcon: { fontSize: 19, opacity: 0.5 },
  navIconActive: { opacity: 1 },
  navLabel: { fontSize: 11, fontWeight: '600', color: '#64748b', marginTop: 2 },
  navLabelActive: { color: '#2e586a', fontWeight: '800' },

  modalHeader: {
    backgroundColor: '#2e586a',
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#fff' },
  modalClose: { fontSize: 20, color: '#fff', fontWeight: '700', paddingHorizontal: 6 },

  multiItemRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  addChipBtn: {
    backgroundColor: '#e0f2fe',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  addChipText: { color: '#2e586a', fontWeight: '700', fontSize: 12 },
  removeItemBtn: {
    backgroundColor: '#fee2e2',
    width: 34,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeItemText: { color: '#b91c1c', fontWeight: '700' },

  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  checkQty: { fontSize: 13, fontWeight: '800', color: '#2e586a', width: 34 },
  checkName: { fontSize: 14, color: '#0f172a', flex: 1 },

  receiptThumb: { width: '100%', height: 190, borderRadius: 12, backgroundColor: '#e2e8f0' },
  tapBillHint: { fontSize: 11, color: '#2e586a', textAlign: 'center', marginTop: 6, fontWeight: '600' },

  starRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 8 },
  starIcon: { fontSize: 32 },

  reasonOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.6)',
    justifyContent: 'center',
    padding: 20,
  },
  reasonCard: { backgroundColor: '#fff', borderRadius: 16, padding: 18 },
  reasonOption: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  reasonOptionText: { fontSize: 14, fontWeight: '600', color: '#1e293b' },

  fullscreenOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullscreenClose: {
    position: 'absolute',
    top: 48,
    right: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    zIndex: 10,
  },
  fullscreenCloseText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  fullscreenImage: { width: '96%', height: '80%' },

  feeEditRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 4, marginTop: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#fff',
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  roleBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    marginHorizontal: 3,
  },
  roleBtnActive: { backgroundColor: '#2e586a' },
  roleBtnText: { color: '#334155', fontWeight: '600', fontSize: 12 },
  roleBtnTextActive: { color: '#fff' },
  primaryBtn: {
    backgroundColor: '#2e586a',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 14,
  },
  primaryBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  secondaryBtn: {
    backgroundColor: '#e2e8f0',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#1e293b', fontWeight: '700', fontSize: 14 },
  dangerBtn: {
    backgroundColor: '#ef4444',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  dangerBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  logoutFullBtn: {
    backgroundColor: '#ef4444',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  logoutFullText: { color: '#fff', fontWeight: '700', fontSize: 15 },

  switchLink: { marginTop: 14, alignItems: 'center' },
  linkText: { color: '#2e586a', fontWeight: '700', fontSize: 13 },
  errorBox: {
    backgroundColor: '#fee2e2',
    color: '#991b1b',
    padding: 10,
    borderRadius: 10,
    marginBottom: 10,
    fontSize: 13,
  },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 10, fontWeight: '800' },

  contactRow: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  callBtn: {
    flex: 1,
    backgroundColor: '#e2e8f0',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  callBtnText: { color: '#0f172a', fontSize: 13, fontWeight: '700' },
  waBtn: {
    flex: 1,
    backgroundColor: '#16a34a',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  waBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  mapBtn: {
    flex: 1,
    backgroundColor: '#2563eb',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  mapBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  progressTrack: { flexDirection: 'row', gap: 4, marginTop: 6 },
  progressStep: { flex: 1, alignItems: 'center' },
  progressBar: { height: 6, width: '100%', borderRadius: 999, marginBottom: 4 },
  progressText: { fontSize: 9, fontWeight: '700' },

  statusRow: { flexDirection: 'row', gap: 6 },
  statusBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
  },
  statusBtnActive: { backgroundColor: '#2e586a' },
  statusBtnText: { fontSize: 11, fontWeight: '700', color: '#334155' },
  statusBtnTextActive: { color: '#fff' },
});