const pool = require('../db/db');
const { sendNotification } = require('../services/notificationService'); // You might need to create this

const appointmentController = {
  // Book appointment
  bookAppointment: async (req, res, next) => {
    try {
      const { doctorId, appointmentDate, startTime, endTime, consultationType = 'video', notes } = req.body;
      const patientId = req.user.id;
      
      // Use availability window
      const availabilityCheck = await pool.query(
        `SELECT 1 FROM doctor_availability da
         WHERE da.doctor_id = $1 
         AND da.day_of_week = $2
         AND da.start_time <= $3::time 
         AND da.end_time >= $4::time 
         AND da.is_available = true`,
        [doctorId, new Date(appointmentDate).getDay(), startTime, (endTime || startTime)]
      );
      
      if (availabilityCheck.rows.length === 0) {
        return res.status(400).json({ 
          success: false,
          error: 'Doctor not available at this time' 
        });
      }
      
      // Determine duration
      const duration = (() => {
        if (endTime) {
          const [sh, sm] = startTime.split(':').map(Number);
          const [eh, em] = endTime.split(':').map(Number);
          return Math.max(1, (eh * 60 + em) - (sh * 60 + sm));
        }
        return 30; // default
      })();
      
      // Check for conflicting appointments using appointment_time + duration_minutes
      const conflictCheck = await pool.query(
        `SELECT id FROM appointments 
         WHERE doctor_id = $1 
         AND appointment_date = $2 
         AND status != 'cancelled'
         AND (
(appointment_time <= $3::time AND (appointment_time + (COALESCE(duration_minutes, 0)::text || ' minutes')::interval) > $3::time)
           OR
(appointment_time < $4::time AND (appointment_time + (COALESCE(duration_minutes, 0)::text || ' minutes')::interval) >= $4::time)
           OR
(appointment_time >= $3::time AND (appointment_time + (COALESCE(duration_minutes, 0)::text || ' minutes')::interval) <= $4::time)
         )`,
        [doctorId, appointmentDate, startTime, endTime || startTime]
      );
      
      if (conflictCheck.rows.length > 0) {
        return res.status(400).json({ 
          success: false,
          error: 'Time slot already booked' 
        });
      }
      
      const appointment = await pool.query(
        `INSERT INTO appointments 
          (patient_id, doctor_id, appointment_date, appointment_time, duration_minutes, status, appointment_type, notes)
         VALUES ($1, $2, $3, $4::time, $5, 'scheduled', $6, $7) 
         RETURNING *`,
        [patientId, doctorId, appointmentDate, startTime, duration, consultationType, notes]
      );
      
      res.json({ 
        success: true, 
        appointment: appointment.rows[0] 
      });
    } catch (error) {
      next(error);
    }
  },

  // Get user appointments
  getUserAppointments: async (req, res, next) => {
    const startTime = Date.now();
    let queryTimeout;
    
    try {
      console.log('📅 getUserAppointments called at:', new Date().toISOString());
      
      const { status, page = 1, limit = 10 } = req.query;
      
      // Check if user is authenticated
      if (!req.user || !req.user.id) {
        console.log('❌ User not authenticated');
        return res.status(401).json({
          success: false,
          error: 'User not authenticated'
        });
      }
      
      // Set a timeout for the entire operation
      queryTimeout = setTimeout(() => {
        console.log('⏰ Query timeout after 30 seconds');
        if (!res.headersSent) {
          res.status(408).json({
            success: false,
            error: 'Request timeout - appointments query took too long'
          });
        }
      }, 30000);
      
      const patientId = req.user.id;
      console.log('📅 Getting appointments for patient:', patientId, { status, page, limit });

      // Calculate offset for pagination
      const offset = (page - 1) * limit;
      
      // Query that matches actual database schema
      let query = `
        SELECT a.id,
               a.doctor_id,
               a.appointment_date,
               a.appointment_time,
               a.duration_minutes,
               a.appointment_type as type,
               a.notes,
               a.status,
               a.created_at,
               a.updated_at,
               CASE 
                 WHEN d.user_id IS NOT NULL THEN COALESCE(u.name, 'Dr. Unknown')
                 ELSE 'Dr. Unknown'
               END as doctor_name,
               COALESCE(d.specialty, 'General Practice') as doctor_specialization
        FROM appointments a
        LEFT JOIN doctors d ON a.doctor_id = d.id
        LEFT JOIN users u ON d.user_id = u.id
        WHERE a.patient_id = $1
      `;
      
      const queryParams = [patientId];
      let paramCount = 1;
      
      if (status) {
        paramCount++;
        query += ` AND a.status = $${paramCount}`;
        queryParams.push(status);
      }
      
      // Simple count query
      let countQuery = `
        SELECT COUNT(*) as total
        FROM appointments a
        WHERE a.patient_id = $1
      `;
      
      if (status) {
        countQuery += ` AND a.status = $2`;
      }
      
      // Get total count
      const countResult = await pool.query(countQuery, status ? [patientId, status] : [patientId]);
      const total = parseInt(countResult.rows[0].total) || 0;
      
      // Add ordering and pagination (force int casts for LIMIT/OFFSET)
      query += ` ORDER BY a.appointment_date DESC, a.appointment_time DESC 
                 LIMIT $${paramCount + 1}::int OFFSET $${paramCount + 2}::int`;
      
      queryParams.push(parseInt(limit), parseInt(offset));
      
      console.log('🔍 Executing query:', query);
      console.log('📊 Query params:', queryParams);
      
      const result = await pool.query(query, queryParams);
      
      console.log('✅ Found appointments:', result.rows.length);
      
      // Clear the timeout
      if (queryTimeout) {
        clearTimeout(queryTimeout);
      }
      
      const duration = Date.now() - startTime;
      console.log(`⏱️ Query completed in ${duration}ms`);
      
      if (!res.headersSent) {
        res.json({
          success: true,
          appointments: result.rows,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            pages: Math.ceil(total / limit)
          },
          meta: {
            queryTime: duration + 'ms'
          }
        });
      }
    } catch (error) {
      // Clear the timeout in case of error
      if (queryTimeout) {
        clearTimeout(queryTimeout);
      }
      
      const duration = Date.now() - startTime;
      console.error('❌ Error getting user appointments:', {
        error: error.message,
        duration: duration + 'ms',
        userId: req.user?.id,
        stack: error.stack
      });
      
      // Only send response if headers haven't been sent
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          error: 'Failed to fetch appointments',
          details: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error',
          meta: {
            queryTime: duration + 'ms'
          }
        });
      }
    }
  },

  // Cancel appointment
  cancelAppointment: async (req, res, next) => {
    try {
      const { appointmentId } = req.params;
      const patientId = req.user.id;

      // First check if appointment exists and belongs to the patient
      const appointmentCheck = await pool.query(
        'SELECT * FROM appointments WHERE id = $1 AND patient_id = $2',
        [appointmentId, patientId]
      );
      
      if (appointmentCheck.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Appointment not found or you do not have permission to cancel it'
        });
      }
      
      const appointment = appointmentCheck.rows[0];
      
      // Check if appointment can be cancelled (e.g., not too close to appointment time)
      const appointmentDateTime = new Date(`${appointment.appointment_date}T${appointment.appointment_time}`);
      const now = new Date();
      const hoursDifference = (appointmentDateTime - now) / (1000 * 60 * 60);
      
      if (hoursDifference < 24) {
        return res.status(400).json({
          success: false,
          error: 'Appointments can only be cancelled at least 24 hours in advance'
        });
      }
      
      // Update appointment status to cancelled
      const result = await pool.query(
        'UPDATE appointments SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
        ['cancelled', appointmentId]
      );
      
      res.json({
        success: true,
        message: 'Appointment cancelled successfully',
        appointment: result.rows[0]
      });
    } catch (error) {
      next(error);
    }
  },

  // Get appointment by ID
  getAppointmentById: async (req, res, next) => {
    try {
      const appointmentId = parseInt(req.params.appointmentId || req.params.id, 10);
      const userId = req.user.id;
      const userRole = req.user.role;

      let query = `
        SELECT 
          a.id,
          a.patient_id,
          a.doctor_id,
          a.appointment_date,
          a.appointment_time,
          a.duration_minutes,
          a.status,
          a.appointment_type,
          a.notes,
          a.created_at,
          a.updated_at,
          du.name AS doctor_name,
          du.email AS doctor_email,
          du.phone AS doctor_phone,
          d.specialty AS doctor_specialization,
          pu.name AS patient_name,
          pu.email AS patient_email,
          pu.phone AS patient_phone
        FROM appointments a
        JOIN doctors d ON a.doctor_id = d.id
        JOIN users du ON d.user_id = du.id
        JOIN users pu ON a.patient_id = pu.id
        WHERE a.id = $1
      `;
      
      const queryParams = [appointmentId];
      
      // Restrict access based on role
      if (userRole === 'patient') {
        query += ' AND a.patient_id = $2';
        queryParams.push(userId);
      } else if (userRole === 'doctor') {
        const dres = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [userId]);
        const did = dres.rows[0]?.id;
        if (!did) {
          return res.status(403).json({ success: false, error: 'Doctor profile not found for this user' });
        }
        query += ' AND a.doctor_id = $2';
        queryParams.push(did);
      }
      // Admin can see all appointments
      
      const result = await pool.query(query, queryParams);
      
      if (result.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Appointment not found'
        });
      }
      
      res.json({
        success: true,
        appointment: result.rows[0]
      });
    } catch (error) {
      next(error);
    }
  },

  // NEW: Complete appointment (for doctors/admin)
  completeAppointment: async (req, res, next) => {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');
      
      const { appointmentId } = req.params;
      const { diagnosis, prescription, notes } = req.body;
      const userId = req.user.id;
      const userRole = req.user.role;

      // Check if appointment exists and user has permission
      let query = 'SELECT * FROM appointments WHERE id = $1';
      const queryParams = [appointmentId];
      
      if (userRole === 'doctor') {
        const dres = await client.query('SELECT id FROM doctors WHERE user_id = $1', [userId]);
        const did = dres.rows[0]?.id;
        if (!did) {
          await client.query('ROLLBACK');
          return res.status(403).json({ success: false, error: 'Doctor profile not found for this user' });
        }
        query += ' AND doctor_id = $2';
        queryParams.push(did);
      }
      
      const appointmentCheck = await client.query(query, queryParams);
      
      if (appointmentCheck.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({
          success: false,
          error: 'Appointment not found or you do not have permission to complete it'
        });
      }
      
      const appointment = appointmentCheck.rows[0];
      
      // Check if appointment is in a completable state
      if (appointment.status !== 'scheduled' && appointment.status !== 'in-progress') {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          error: 'Only scheduled or in-progress appointments can be completed'
        });
      }
      
      // Update appointment status to completed and add medical notes
      const result = await client.query(
        `UPDATE appointments 
         SET status = 'completed', 
             diagnosis = $1, 
             prescription = $2, 
             doctor_notes = $3,
             completed_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP 
         WHERE id = $4 
         RETURNING *`,
        [diagnosis, prescription, notes, appointmentId]
      );
      
      // Check if feedback already exists for this appointment
      const feedbackCheck = await client.query(
        'SELECT id FROM feedback WHERE appointment_id = $1',
        [appointmentId]
      );
      
      // If no feedback exists yet, create a placeholder for feedback eligibility
      if (feedbackCheck.rows.length === 0) {
        await client.query(
          `INSERT INTO feedback (appointment_id, patient_id, doctor_id, status)
           VALUES ($1, $2, $3, 'eligible')`,
          [appointmentId, appointment.patient_id, appointment.doctor_id]
        );
      }
      
      await client.query('COMMIT');
      
      // Send notification to patient about completed appointment and feedback request
      try {
        const patientInfo = await client.query(
'SELECT email, name FROM users WHERE id = $1',
          [appointment.patient_id]
        );
        
        if (patientInfo.rows.length > 0) {
          const patient = patientInfo.rows[0];
          // You would implement your notification service here
          await sendNotification({
            to: patient.email,
            subject: 'Your Appointment Has Been Completed',
message: `Dear ${patient.name}, your appointment with your doctor has been completed. Please provide your feedback to help us improve our services.`,
            type: 'appointment_completed'
          });
        }
      } catch (notificationError) {
        console.error('Failed to send notification:', notificationError);
        // Don't fail the whole request if notification fails
      }
      
      res.status(200).json({
        success: true,
        message: 'Appointment completed successfully. Patient can now submit feedback.',
        data: result.rows[0]
      });
      
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('Complete appointment error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to complete appointment'
      });
    } finally {
      client.release();
    }
  },

  // NEW: Start appointment (for doctors)
  startAppointment: async (req, res, next) => {
    try {
      const { appointmentId } = req.params;
      const userId = req.user.id;
      const userRole = req.user.role;

      // Check if appointment exists and doctor has permission
      let query = 'SELECT * FROM appointments WHERE id = $1';
      const queryParams = [appointmentId];
      
      if (userRole === 'doctor') {
        query += ' AND doctor_id = $2';
        queryParams.push(userId);
      }
      
      const appointmentCheck = await pool.query(query, queryParams);
      
      if (appointmentCheck.rows.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Appointment not found or you do not have permission to start it'
        });
      }
      
      const appointment = appointmentCheck.rows[0];
      
      // Check if appointment is in a startable state
      if (appointment.status !== 'scheduled') {
        return res.status(400).json({
          success: false,
          error: 'Only scheduled appointments can be started'
        });
      }
      
      // Update appointment status to in-progress
      const result = await pool.query(
        `UPDATE appointments 
         SET status = 'in-progress', 
             started_at = CURRENT_TIMESTAMP,
             updated_at = CURRENT_TIMESTAMP 
         WHERE id = $1 
         RETURNING *`,
        [appointmentId]
      );
      
      res.status(200).json({
        success: true,
        message: 'Appointment started successfully',
        data: result.rows[0]
      });
      
    } catch (error) {
      console.error('Start appointment error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to start appointment'
      });
    }
  },

  // NEW: Get appointments for doctor
  getDoctorAppointments: async (req, res, next) => {
    try {
      const { status, date, page = 1, limit = 10 } = req.query;

      // Resolve doctor_id from current user
      const doctorRes = await pool.query('SELECT id FROM doctors WHERE user_id = $1', [req.user.id]);
      if (doctorRes.rows.length === 0) {
        return res.json({ success: true, appointments: [], pagination: { page: 1, limit: 0, total: 0, pages: 0 } });
      }
      const doctorId = doctorRes.rows[0].id;

      // Calculate offset for pagination
      const offset = (page - 1) * limit;
      
      let base = `
        FROM appointments a
        JOIN users p ON a.patient_id = p.id
        WHERE a.doctor_id = $1
      `;
      
      const queryParams = [doctorId];
      let paramCount = 1;
      
      if (status) {
        paramCount++;
        base += ` AND a.status = $${paramCount}`;
        queryParams.push(status);
      }
      
      if (date) {
        paramCount++;
        base += ` AND a.appointment_date = $${paramCount}`;
        queryParams.push(date);
      }
      
      // Count total records for pagination
      const countQuery = `SELECT COUNT(*) ${base}`;
      const countResult = await pool.query(countQuery, queryParams);
      const total = parseInt(countResult.rows[0].count) || 0;
      
      // Add ordering and pagination
      const dataQuery = `
        SELECT a.*, 
               p.name as patient_name,
               p.email as patient_email,
               p.phone as patient_phone
        ${base}
        ORDER BY a.appointment_date DESC, a.appointment_time DESC
        LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}
      `;
      
      queryParams.push(parseInt(limit), (parseInt(page) - 1) * parseInt(limit));
      
      const result = await pool.query(dataQuery, queryParams);
      
      res.json({
        success: true,
        appointments: result.rows,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit)
        }
      });
    } catch (error) {
      next(error);
    }
  }
};

module.exports = appointmentController;