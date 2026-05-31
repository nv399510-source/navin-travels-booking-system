import { firebaseConfig } from './firebase-config.js';
import { initializeApp, getAnalytics } from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
} from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  setDoc,
  addDoc,
  collection,
  getDocs,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  getDoc,
} from 'https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js';

const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
const auth = getAuth(app);
const db = getFirestore(app);
const API_BASE_URL = '';
let currentUser = null;
let currentUserProfile = null;

setPersistence(auth, browserLocalPersistence).catch(() => {
  console.warn('Unable to set persistence');
});

function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

function showSpinner(show = true) {
  const spinner = document.getElementById('spinner');
  if (!spinner) return;
  spinner.style.display = show ? 'flex' : 'none';
}

function redirect(path) {
  window.location.href = path;
}

function updateAuthButtons(user) {
  const authButtons = document.querySelectorAll('.auth-required');
  authButtons.forEach((item) => {
    item.style.display = user ? 'inline-flex' : 'none';
  });
  const guestButtons = document.querySelectorAll('.guest-only');
  guestButtons.forEach((item) => {
    item.style.display = user ? 'none' : 'inline-flex';
  });
  const userName = document.getElementById('user-name');
  if (userName) {
    userName.textContent = user?.email || 'Guest';
  }
}

function toggleTheme() {
  const html = document.documentElement;
  const currentTheme = html.getAttribute('data-theme');
  const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', nextTheme);
  localStorage.setItem('navinTheme', nextTheme);
}

function restoreTheme() {
  const savedTheme = localStorage.getItem('navinTheme') || 'light';
  document.documentElement.setAttribute('data-theme', savedTheme);
}

async function createUserProfile(uid, name, email) {
  const userRef = doc(db, 'users', uid);
  await setDoc(userRef, {
    uid,
    name,
    email,
    role: 'customer',
    createdAt: serverTimestamp(),
  });
}

async function getUserProfile(uid) {
  try {
    const profileRef = doc(db, 'users', uid);
    const snapshot = await getDoc(profileRef);
    return snapshot.exists() ? snapshot.data() : null;
  } catch (error) {
    return null;
  }
}

function getAuthToken() {
  if (!currentUser) return null;
  return currentUser.getIdToken();
}

async function apiRequest(path, options = {}) {
  const token = currentUser ? await getAuthToken() : null;
  const headers = options.headers || {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  headers['Content-Type'] = 'application/json';
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  return await response.json();
}

async function submitRegistrationForm(event) {
  event.preventDefault();
  if (!currentUser) {
    showToast('Please login before submitting registration.', 'warning');
    return redirect('login.html');
  }
  showSpinner(true);
  const form = event.target;
  const data = {
    fullName: form.fullName.value,
    email: form.email.value,
    phone: form.phone.value,
    fromLocation: form.fromLocation.value,
    toLocation: form.toLocation.value,
    travelDate: form.travelDate.value,
    seats: form.seats.value,
    gender: form.gender.value,
    address: form.address.value,
  };
  try {
    const result = await apiRequest('/api/customers', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (result.errors || result.error) {
      throw new Error((result.errors || [result.error]).join(', '));
    }
    form.reset();
    showToast('Customer registration saved successfully.');
  } catch (error) {
    showToast(error.message || 'Registration failed', 'danger');
  } finally {
    showSpinner(false);
  }
}

async function submitBookingForm(event) {
  event.preventDefault();
  if (!currentUser) {
    showToast('Please login to create a booking.', 'warning');
    return redirect('login.html');
  }
  showSpinner(true);
  const form = event.target;
  const data = {
    fullName: form.fullName.value,
    email: form.email.value,
    phone: form.phone.value,
    fromLocation: form.fromLocation.value,
    toLocation: form.toLocation.value,
    travelDate: form.travelDate.value,
    seats: form.seats.value,
    gender: form.gender.value,
    address: form.address.value,
  };
  try {
    const result = await apiRequest('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (result.errors || result.error) {
      throw new Error((result.errors || [result.error]).join(', '));
    }
    form.reset();
    showToast('Booking confirmed. Check your booking history.');
    if (window.location.pathname.includes('dashboard.html')) {
      loadBookingHistory();
    }
  } catch (error) {
    showToast(error.message || 'Booking failed', 'danger');
  } finally {
    showSpinner(false);
  }
}

async function loadBookingHistory() {
  const historyContainer = document.getElementById('booking-history');
  if (!historyContainer) return;
  showSpinner(true);
  try {
    const result = await apiRequest('/api/bookings');
    if (result.error) throw new Error(result.error);
    const rows = result.bookings.map((booking) => {
      const date = new Date(booking.travelDate).toLocaleDateString();
      return `<tr>
        <td>${booking.fullName}</td>
        <td>${booking.email}</td>
        <td>${booking.fromLocation}</td>
        <td>${booking.toLocation}</td>
        <td>${date}</td>
        <td>${booking.seats}</td>
      </tr>`;
    });
    historyContainer.innerHTML = rows.join('') || '<tr><td colspan="6">No bookings found</td></tr>';
  } catch (error) {
    showToast(error.message || 'Could not load bookings', 'danger');
  } finally {
    showSpinner(false);
  }
}

async function initAdminPage() {
  const adminMessage = document.getElementById('admin-message');
  if (!currentUserProfile || currentUserProfile.role !== 'admin') {
    if (adminMessage) {
      adminMessage.textContent = 'Admin access required. Please sign in as an admin account.';
    }
    return;
  }

  const totalCustomersNode = document.getElementById('total-customers');
  const totalBookingsNode = document.getElementById('total-bookings');
  const recentCustomersNode = document.getElementById('recent-registrations');
  const customerSearch = document.getElementById('customer-search');
  const exportButton = document.getElementById('export-customers');

  const customersCollection = collection(db, 'customers');
  onSnapshot(query(customersCollection, orderBy('createdAt', 'desc')), async (snapshot) => {
    const customers = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
    totalCustomersNode.textContent = customers.length;
    recentCustomersNode.innerHTML = customers.slice(0, 5).map((customer) => {
      const date = customer.travelDate ? new Date(customer.travelDate).toLocaleDateString() : '-';
      return `<li><strong>${customer.fullName}</strong> • ${customer.fromLocation} → ${customer.toLocation} • ${date}</li>`;
    }).join('') || '<li>No registrations yet.</li>';
    renderCustomerTable(customers);

    const bookingSnapshot = await getDocs(collection(db, 'bookings'));
    totalBookingsNode.textContent = bookingSnapshot.size;
  });

  if (customerSearch) {
    customerSearch.addEventListener('input', (event) => {
      const list = document.querySelectorAll('#customer-table tbody tr');
      list.forEach((row) => {
        const content = row.textContent.toLowerCase();
        row.style.display = content.includes(event.target.value.toLowerCase()) ? '' : 'none';
      });
    });
  }
  if (exportButton) {
    exportButton.addEventListener('click', exportCustomersToCsv);
  }
}

function renderCustomerTable(customers) {
  const tableBody = document.querySelector('#customer-table tbody');
  if (!tableBody) return;
  tableBody.innerHTML = customers.map((customer) => {
    const createdAt = customer.createdAt ? new Date(customer.createdAt.seconds * 1000).toLocaleString() : '-';
    return `<tr>
      <td>${customer.fullName}</td>
      <td>${customer.email}</td>
      <td>${customer.phone}</td>
      <td>${customer.fromLocation}</td>
      <td>${customer.toLocation}</td>
      <td>${createdAt}</td>
      <td><button class="button button-sm button-danger" data-id="${customer.id}">Delete</button></td>
    </tr>`;
  }).join('');

  const deleteButtons = document.querySelectorAll('button[data-id]');
  deleteButtons.forEach((button) => {
    button.addEventListener('click', () => deleteCustomer(button.dataset.id));
  });
}

async function deleteCustomer(customerId) {
  if (!confirm('Delete this customer record?')) return;
  showSpinner(true);
  try {
    const result = await apiRequest(`/api/customers/${customerId}`, { method: 'DELETE' });
    if (result.error) throw new Error(result.error);
    showToast('Customer deleted successfully.');
  } catch (error) {
    showToast(error.message || 'Delete failed', 'danger');
  } finally {
    showSpinner(false);
  }
}

function exportCustomersToCsv() {
  const rows = [['Name', 'Email', 'Phone', 'From', 'To', 'Travel Date', 'Seats', 'Gender', 'Address']];
  document.querySelectorAll('#customer-table tbody tr').forEach((row) => {
    if (row.style.display === 'none') return;
    const values = Array.from(row.children).slice(0, 8).map((cell) => cell.textContent.trim());
    rows.push(values);
  });
  const csv = rows.map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'navin-travels-customers.csv';
  anchor.click();
  URL.revokeObjectURL(url);
}

window.showToast = showToast;

function setupPageListeners() {
  const registrationForm = document.getElementById('customer-registration-form');
  if (registrationForm) {
    registrationForm.addEventListener('submit', submitRegistrationForm);
  }

  const bookingForm = document.getElementById('booking-form');
  if (bookingForm) {
    bookingForm.addEventListener('submit', submitBookingForm);
  }

  const logoutButton = document.getElementById('logout-button');
  if (logoutButton) {
    logoutButton.addEventListener('click', async () => {
      try {
        await signOut(auth);
        showToast('Logged out successfully');
        redirect('login.html');
      } catch (error) {
        showToast('Logout failed', 'danger');
      }
    });
  }

  const themeToggle = document.getElementById('theme-toggle');
  if (themeToggle) {
    themeToggle.addEventListener('click', toggleTheme);
  }

  const signupForm = document.getElementById('signup-form');
  if (signupForm) {
    signupForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const name = signupForm.fullName.value;
      const email = signupForm.email.value;
      const password = signupForm.password.value;
      showSpinner(true);
      try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        await createUserProfile(userCredential.user.uid, name, email);
        showToast('Account created successfully');
        redirect('dashboard.html');
      } catch (error) {
        showToast(error.message || 'Signup failed', 'danger');
      } finally {
        showSpinner(false);
      }
    });
  }

  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = loginForm.email.value;
      const password = loginForm.password.value;
      showSpinner(true);
      try {
        await signInWithEmailAndPassword(auth, email, password);
        showToast('Login successful');
        redirect('dashboard.html');
      } catch (error) {
        showToast(error.message || 'Login failed', 'danger');
      } finally {
        showSpinner(false);
      }
    });
  }

  const resetForm = document.getElementById('reset-form');
  if (resetForm) {
    resetForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const email = resetForm.email.value;
      showSpinner(true);
      try {
        await sendPasswordResetEmail(auth, email);
        showToast('Password reset email sent');
      } catch (error) {
        showToast(error.message || 'Reset failed', 'danger');
      } finally {
        showSpinner(false);
      }
    });
  }
}

async function initializeAppState(user) {
  currentUser = user;
  if (user) {
    currentUserProfile = await getUserProfile(user.uid);
  } else {
    currentUserProfile = null;
  }
  updateAuthButtons(user);
  if (window.location.pathname.includes('dashboard.html')) {
    if (!user) return redirect('login.html');
    loadBookingHistory();
  }
  if (window.location.pathname.includes('bookings.html')) {
    if (!user) return redirect('login.html');
    loadBookingHistory();
  }
  if (window.location.pathname.includes('admin.html')) {
    if (!user) return redirect('login.html');
    initAdminPage();
  }
}

window.addEventListener('DOMContentLoaded', () => {
  restoreTheme();
  setupPageListeners();
  onAuthStateChanged(auth, (user) => {
    initializeAppState(user);
  });
});
