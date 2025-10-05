/* Quick API integration test for TeleTabib
   Runs: login -> doctors -> availability -> book -> list -> cancel
*/
const axios = require('axios');

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:5002/api';

async function main() {
  console.log('BASE_URL =', BASE_URL);

  try {
    // 1) Health check
    const health = await axios.get(`${BASE_URL.replace(/\/$/, '')}/health`);
    console.log('Health:', health.data);
  } catch (e) {
    console.error('Health check failed:', e.response?.data || e.message);
    process.exit(1);
  }

  let token;
  let doctorId;
  let apptId;

  try {
    // 2) Login as patient (from LOGIN_CREDENTIALS.md)
    const loginRes = await axios.post(`${BASE_URL}/auth/sign-in`, {
      email: 'patient1@gmail.com',
      password: 'password123'
    }, { timeout: 15000 });
    // token may be in data.data.token
    token = loginRes.data?.data?.token || loginRes.data?.token;
    if (!token) throw new Error('No token in login response');
    console.log('Login OK, token length:', token.length);
  } catch (e) {
    console.error('Login failed:', e.response?.data || e.message);
    process.exit(1);
  }

  const api = axios.create({
    baseURL: BASE_URL,
    timeout: 20000,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    }
  });

  try {
    // 3) Get doctors
    const doctors = await api.get('/doctors', { params: { page: 1, limit: 1 } });
    const first = (doctors.data?.doctors || doctors.data?.data || [])[0];
    if (!first?.id) throw new Error('No doctor found');
    doctorId = first.id;
    console.log('Using doctorId =', doctorId);
  } catch (e) {
    console.error('Fetch doctors failed:', e.response?.data || e.message);
    process.exit(1);
  }

  // Date: tomorrow
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const dateStr = `${yyyy}-${mm}-${dd}`;

  let slot;
  try {
    // 4) Availability slots
    const slotsRes = await api.get(`/availability/${doctorId}/slots`, { params: { date: dateStr } });
    const slots = slotsRes.data?.slots || slotsRes.data?.data || [];
    console.log('Available slots:', slots);
    if (!Array.isArray(slots) || slots.length === 0) {
      console.warn('No available slots for', dateStr, '— skipping booking test');
      process.exit(0);
    }
    slot = slots[0];
    console.log('Using slot =', slot);
  } catch (e) {
    console.error('Get slots failed:', e.response?.data || e.message);
    process.exit(1);
  }

  try {
    // 5) Book appointment
    const bookRes = await api.post('/appointments/book', {
      doctorId: doctorId,
      appointmentDate: dateStr,
      startTime: slot,
      consultationType: 'Consultation',
      notes: 'Automated test appointment'
    });
    apptId = bookRes.data?.appointment?.id || bookRes.data?.data?.id;
    if (!apptId) throw new Error('No appointment id returned');
    console.log('Booked appt id =', apptId);
  } catch (e) {
    // If slot taken by a race, report and continue
    console.error('Booking failed:', e.response?.data || e.message);
    process.exit(1);
  }

  try {
    // 6) List my appointments
    const myAppts = await api.get('/appointments/my-appointments', { params: { page: 1, limit: 5 } });
    const list = myAppts.data?.appointments || [];
    console.log('My appointments count:', list.length);
  } catch (e) {
    console.error('List my appointments failed:', e.response?.data || e.message);
    // not fatal
  }

  try {
    // 7) Cancel the appointment to clean up
    if (apptId) {
      const cancelRes = await api.patch(`/appointments/${apptId}/cancel`);
      console.log('Cancel status:', cancelRes.data?.success);
    }
  } catch (e) {
    console.error('Cancel failed:', e.response?.data || e.message);
    // not fatal
  }

  console.log('All API checks done.');
}

main().catch((e) => {
  console.error('Unexpected error:', e);
  process.exit(1);
});
