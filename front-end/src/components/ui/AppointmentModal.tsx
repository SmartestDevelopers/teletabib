'use client'

import { useEffect, useState } from 'react'
import { Button } from './button'
import { Input } from './input'
import { Label } from './label'
import { CardContent, CardHeader, CardTitle } from './card'
import { Badge } from './badge'
import { 
  X, 
  MapPin, 
  User,
  CheckCircle
} from 'lucide-react'
import { Doctor } from '@/lib/dataService'

interface AppointmentModalProps {
  doctor: Doctor | null
  isOpen: boolean
  onClose: () => void
  onConfirm: (appointmentData: AppointmentData) => void
}

interface AppointmentData {
  doctorId: string | number
  doctorName: string
  date: string
  time: string
  type: string
  notes: string
}

export default function AppointmentModal({ 
  doctor, 
  isOpen, 
  onClose, 
  onConfirm 
}: AppointmentModalProps) {
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [type, setType] = useState('Consultation')
  const [notes, setNotes] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [availableSlots, setAvailableSlots] = useState<string[]>([])
  const [isLoadingSlots, setIsLoadingSlots] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!date || !time) {
      alert('Please select both date and time for the appointment')
      return
    }
    
    setIsSubmitting(true)
    
    try {
      const appointmentData: AppointmentData = {
        doctorId: doctor.id,
        doctorName: doctor.name,
        date,
        time,
        type,
        notes
      }
      
      console.log('🚀 Submitting appointment data:', appointmentData)
      
      // Add timeout to prevent infinite loading
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Request timeout')), 30000)
      )
      
      await Promise.race([
        onConfirm(appointmentData),
        timeoutPromise
      ])
      
      console.log('✅ Appointment confirmed, closing modal')
      handleClose()
    } catch (error: any) {
      console.error('❌ Error scheduling appointment:', error)
      console.error('Full error object:', {
        message: error?.message,
        response: error?.response,
        code: error?.code,
        config: error?.config,
        stack: error?.stack
      })
      
      // Check the actual error response to provide appropriate feedback
      let errorMessage = 'Failed to schedule appointment. Please try again.'
      let shouldRefreshSlots = false
      
      if (error?.response?.data?.error || error?.message) {
        const serverError = error?.response?.data?.error || error?.message || ''
        
        // Check if it's specifically a slot unavailability error
        if (serverError.toLowerCase().includes('slot') && 
            (serverError.toLowerCase().includes('taken') || 
             serverError.toLowerCase().includes('unavailable') ||
             serverError.toLowerCase().includes('booked'))) {
          errorMessage = 'Selected time slot is no longer available. Please choose another slot.'
          shouldRefreshSlots = true
        } else if (serverError.toLowerCase().includes('authentication') || 
                   serverError.toLowerCase().includes('token')) {
          errorMessage = 'Your session has expired. Please log in again.'
        } else if (serverError.toLowerCase().includes('network') || 
                   serverError.toLowerCase().includes('timeout')) {
          errorMessage = 'Network error. Please check your connection and try again.'
        } else if (serverError.toLowerCase().includes('validation')) {
          errorMessage = 'Please check all required fields and try again.'
        } else if (serverError.trim()) {
          // Use the server error message if it's meaningful
          errorMessage = serverError
        }
      }
      
      // Only refresh slots if it's specifically a slot availability issue
      if (shouldRefreshSlots && doctor && date) {
        try {
          setIsLoadingSlots(true)
          const { getAvailableSlots } = await import('@/lib/dataService')
          const slots = await getAvailableSlots(doctor.id, date)
          setAvailableSlots(slots)
          // Clear the time if it is no longer available
          setTime((prev) => (prev && !slots.includes(prev) ? '' : prev))
        } catch (e) {
          console.error('Failed to refresh available slots after booking error', e)
        } finally {
          setIsLoadingSlots(false)
        }
      }
      
      alert(errorMessage)
    } finally {
      console.log('🔄 Resetting submission state')
      setIsSubmitting(false)
    }
  }

  const resetForm = () => {
    setDate('')
    setTime('')
    setType('Consultation')
    setNotes('')
    setIsSubmitting(false)
  }
  
  const handleClose = () => {
    resetForm()
    onClose()
  }

  const appointmentTypes = [
    'Consultation',
    'Follow-up',
    'Emergency',
    'Routine Check-up',
    'Specialist Visit'
  ]

  // Fetch available slots when date changes
  useEffect(() => {
    const fetchSlots = async () => {
      try {
        if (!doctor || !date) {
          setAvailableSlots([])
          return
        }
        setIsLoadingSlots(true)
        const { getAvailableSlots } = await import('@/lib/dataService')
        const slots = await getAvailableSlots(doctor.id, date)
        setAvailableSlots(slots)
      } catch (e) {
        console.error('Failed to load available slots', e)
        setAvailableSlots([])
      } finally {
        setIsLoadingSlots(false)
        // Reset selected time if it is no longer available
        setTime((prev) => (prev && !availableSlots.includes(prev) ? '' : prev))
      }
    }
    fetchSlots()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, doctor?.id])

  // Return null after all hooks have been called
  if (!isOpen || !doctor) return null

  return (
    <div className="fixed inset-0 backdrop-blur-sm bg-black/30 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto shadow-xl">
        <CardHeader className="flex items-center justify-between">
          <CardTitle className="text-lg">Schedule Appointment</CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleClose}
            className="h-8 w-8 p-0"
          >
            <X className="h-4 w-4" />
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Doctor Info */}
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                <User className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">{doctor.name}</h3>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary" className="text-xs">
                    {doctor.specialization}
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    {doctor.location}
                  </Badge>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-600">
              <MapPin className="w-4 h-4" />
              <span>{doctor.location}, {doctor.city}</span>
            </div>
          </div>

          {/* Appointment Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="date">Date</Label>
                <Input
                  id="date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  min={new Date().toISOString().split('T')[0]}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="time">Time</Label>
                <select
                  id="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  required
                  disabled={!date || isLoadingSlots}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50"
                >
                  <option value="">{isLoadingSlots ? 'Loading slots...' : 'Select time'}</option>
                  {availableSlots.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
                {!isLoadingSlots && date && availableSlots.length === 0 && (
                  <p className="text-xs text-red-600">No available slots for the selected date.</p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="type">Appointment Type</Label>
              <select
                id="type"
                value={type}
                onChange={(e) => setType(e.target.value)}
                required
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {appointmentTypes.map((appType) => (
                  <option key={appType} value={appType}>
                    {appType}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Notes (Optional)</Label>
              <textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                placeholder="Any specific concerns or symptoms..."
              />
            </div>

            {/* Consultation Fee */}
            <div className="bg-blue-50 rounded-lg p-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-600">Consultation Fee:</span>
                <span className="font-semibold text-blue-900">Rs. {doctor.consultationFee}</span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleClose}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || !date || !time}
                className="flex-1"
              >
                {isSubmitting ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Scheduling...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Schedule Appointment
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </div>
    </div>
  )
}
