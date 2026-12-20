/**
 * Meya Meya (مية مية) - Form Validators
 * Client-side validation for authentication forms
 */

/**
 * Validate an email address
 * @param {string} email
 * @returns {string|null} Error key or null if valid
 */
function validateEmail(email) {
  if (!email || !email.trim()) return 'fieldRequired';
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email.trim())) return 'invalidEmail';
  return null;
}

/**
 * Validate a password
 * @param {string} password
 * @returns {string|null} Error key or null if valid
 */
function validatePassword(password) {
  if (!password) return 'fieldRequired';
  if (password.length < 8) return 'passwordTooShort';
  if (!/[A-Z]/.test(password)) return 'passwordNeedsUppercase';
  if (!/[a-z]/.test(password)) return 'passwordNeedsLowercase';
  if (!/[0-9]/.test(password)) return 'passwordNeedsNumber';
  return null;
}

/**
 * Validate that passwords match
 * @param {string} password
 * @param {string} confirmPassword
 * @returns {string|null} Error key or null if matching
 */
function validatePasswordMatch(password, confirmPassword) {
  if (!confirmPassword) return 'fieldRequired';
  if (password !== confirmPassword) return 'passwordsMismatch';
  return null;
}

/**
 * Validate a full name
 * @param {string} name
 * @returns {string|null} Error key or null if valid
 */
function validateName(name) {
  if (!name || !name.trim()) return 'fieldRequired';
  if (name.trim().length < 3) return 'nameTooShort';
  return null;
}

/**
 * Validate a complete signup form
 * @param {object} fields - { fullName, email, password, confirmPassword }
 * @returns {object} - { valid: boolean, errors: { fieldName: errorKey } }
 */
function validateSignUpForm(fields) {
  const errors = {};
  
  const nameErr = validateName(fields.fullName);
  if (nameErr) errors.fullName = nameErr;

  const emailErr = validateEmail(fields.email);
  if (emailErr) errors.email = emailErr;

  const passErr = validatePassword(fields.password);
  if (passErr) errors.password = passErr;

  const matchErr = validatePasswordMatch(fields.password, fields.confirmPassword);
  if (matchErr) errors.confirmPassword = matchErr;

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Validate a complete login form
 * @param {object} fields - { email, password }
 * @returns {object} - { valid: boolean, errors: { fieldName: errorKey } }
 */
function validateLoginForm(fields) {
  const errors = {};

  const emailErr = validateEmail(fields.email);
  if (emailErr) errors.email = emailErr;

  if (!fields.password) errors.password = 'fieldRequired';

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Validate forgot password form
 * @param {object} fields - { email }
 * @returns {object} - { valid: boolean, errors: { fieldName: errorKey } }
 */
function validateForgotForm(fields) {
  const errors = {};

  const emailErr = validateEmail(fields.email);
  if (emailErr) errors.email = emailErr;

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Validate reset password form
 * @param {object} fields - { password, confirmPassword }
 * @returns {object} - { valid: boolean, errors: { fieldName: errorKey } }
 */
function validateResetForm(fields) {
  const errors = {};

  const passErr = validatePassword(fields.password);
  if (passErr) errors.password = passErr;

  const matchErr = validatePasswordMatch(fields.password, fields.confirmPassword);
  if (matchErr) errors.confirmPassword = matchErr;

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

export {
  validateEmail,
  validatePassword,
  validatePasswordMatch,
  validateName,
  validateSignUpForm,
  validateLoginForm,
  validateForgotForm,
  validateResetForm
};
