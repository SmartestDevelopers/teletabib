// Diagnostic utility to test API connectivity and authentication
import { getApiBaseUrl, getToken } from '@/lib/auth'

export async function runDiagnostics() {
  console.log('🔧 Running API Diagnostics...')
  
  // 1. Check environment variables
  console.log('1️⃣ Environment Configuration:')
  console.log('  NEXT_PUBLIC_API_BASE_URL:', process.env.NEXT_PUBLIC_API_BASE_URL)
  console.log('  Resolved API Base URL:', getApiBaseUrl())
  
  // 2. Check authentication
  console.log('\n2️⃣ Authentication:')
  const token = getToken()
  console.log('  Token exists:', !!token)
  console.log('  Token length:', token?.length || 0)
  console.log('  Token preview:', token ? `${token.substring(0, 20)}...` : 'No token')
  
  // 3. Test basic connectivity
  console.log('\n3️⃣ Basic Connectivity:')
  try {
    const healthResponse = await fetch(`${getApiBaseUrl()}/health`)
    console.log('  Health endpoint status:', healthResponse.status)
    console.log('  Health endpoint ok:', healthResponse.ok)
    const healthData = await healthResponse.json()
    console.log('  Health response:', healthData)
  } catch (error) {
    console.error('  Health endpoint failed:', error)
  }
  
  // 4. Test authenticated request
  console.log('\n4️⃣ Authenticated Request Test:')
  try {
    const response = await fetch(`${getApiBaseUrl()}/doctors?page=1&limit=1`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` })
      }
    })
    console.log('  Doctors endpoint status:', response.status)
    console.log('  Doctors endpoint ok:', response.ok)
    console.log('  Response headers:', Object.fromEntries(response.headers.entries()))
    
    if (!response.ok) {
      const errorText = await response.text()
      console.error('  Error response body:', errorText)
    } else {
      const data = await response.json()
      console.log('  Success response:', data)
    }
  } catch (error) {
    console.error('  Authenticated request failed:', error)
    console.error('  Error details:', {
      name: error?.name,
      message: error?.message,
      cause: error?.cause
    })
  }
  
  // 5. Test appointment booking format
  console.log('\n5️⃣ Appointment Booking Payload Test:')
  const testPayload = {
    doctorId: 1,
    appointmentDate: '2025-09-29',
    startTime: '10:00',
    consultationType: 'Consultation',
    notes: 'Test appointment'
  }
  console.log('  Test payload:', testPayload)
  
  try {
    const response = await fetch(`${getApiBaseUrl()}/appointments/book`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { 'Authorization': `Bearer ${token}` })
      },
      body: JSON.stringify(testPayload)
    })
    console.log('  Booking endpoint status:', response.status)
    console.log('  Booking endpoint ok:', response.ok)
    
    const responseText = await response.text()
    console.log('  Booking response:', responseText)
  } catch (error) {
    console.error('  Booking request failed:', error)
  }
  
  console.log('\n✅ Diagnostics complete!')
}