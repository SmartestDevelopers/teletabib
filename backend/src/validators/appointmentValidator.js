const { body, param, validationResult } = require('express-validator');
const { ValidationError } = require('../utils/errors/AppError');

// Create appointment validation (aligned API)
// Payload: { doctorId, appointmentDate, startTime, endTime, consultationType?, notes? }
const validateCreateAppointment = [
  body('doctorId')
    .isInt({ min: 1 })
    .withMessage('Valid doctor ID is required'),

  body('appointmentDate')
    .isISO8601()
    .withMessage('Valid appointment date is required')
    .custom((value) => {
      const d = new Date(value);
      const today = new Date();
      // Zero out time for date-only compare
      d.setHours(0,0,0,0);
      today.setHours(0,0,0,0);
      if (d < today) {
        throw new Error('Appointment date must be today or in the future');
      }
      return true;
    }),

  body('startTime')
    .matches(/^([01]?\d|2[0-3]):[0-5]\d$/)
    .withMessage('startTime must be in HH:mm format'),

  body('endTime')
    .optional({ nullable: true })
    .matches(/^([01]?\d|2[0-3]):[0-5]\d$/)
    .withMessage('endTime must be in HH:mm format'),

  body('consultationType')
    .optional()
    .isIn(['video', 'voice', 'chat'])
    .withMessage('consultationType must be one of: video, voice, chat'),

  body('notes')
    .optional()
    .trim()
    .isLength({ max: 1000 })
    .withMessage('Notes cannot exceed 1000 characters'),

  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      throw new ValidationError('Validation failed', errors.array());
    }

    // Additional logical validation: endTime after startTime (if provided)
    if (req.body.endTime) {
      const [sh, sm] = req.body.startTime.split(':').map(Number);
      const [eh, em] = req.body.endTime.split(':').map(Number);
      const start = sh * 60 + sm;
      const end = eh * 60 + em;
      if (end <= start) {
        throw new ValidationError('Validation failed', [{
          msg: 'endTime must be after startTime',
          param: 'endTime',
          location: 'body'
        }]);
      }
    }

    next();
  }
];

// Appointment ID validation (supports :appointmentId or :id)
const validateAppointmentId = [
  (req, res, next) => {
    const idStr = req.params.appointmentId || req.params.id;
    const id = Number(idStr);
    if (!Number.isInteger(id) || id < 1) {
      throw new ValidationError('Validation failed', [{
        msg: 'Valid appointment ID is required',
        param: 'appointmentId',
        location: 'params'
      }]);
    }
    next();
  }
];

module.exports = {
  validateCreateAppointment,
  validateAppointmentId
};
