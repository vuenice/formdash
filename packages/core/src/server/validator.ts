import type { FormDefinition, FormField } from "../types/index.js";
import { recordTelemetryUsage } from "../telemetry.js";

export interface ValidationResult {
    isValid: boolean;
    errors: Record<string, string>;
    cleanedData: Record<string, any>;
    isSpam: boolean;
}

export function validateSubmission(
    form: FormDefinition,
    rawPayload: Record<string, any>
): ValidationResult {
    recordTelemetryUsage(
        'validateSubmission',
        (form.fields || []).map((f) => f.type)
    );
    const errors: Record<string, string> = {};
    const cleanedData: Record<string, any> = {};

    // 1. Honeypot check : Bots fill hidden fields
    const honeypotfield = rawPayload['_fd_hp'];
    if(form.settings.enableHoneypot && honeypotfield && String(honeypotfield).trim().length > 0) {
        return {
            isValid: false,
            errors: { _general: 'Spam detected'},
            cleanedData: {},
            isSpam: true,
        };
    }

    // 2. Validate each field according to the form schema
    for(const field of form.fields) {
        const value = rawPayload[field.name];
        // Check required rule
        if(field.validation.required) {
            const isEmpty = value === undefined || value === null || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.length === 0);
            if(isEmpty) {
                errors[field.name] = field.validation.customErrorMessage || `${field.label} is required.`;
                continue;
            }
        }

        // Skip further checks if value is absent and not required
        if (value === undefined || value === null || value === '') {
            continue;
        }

        //  Email validation
        if(field.type === 'email' && typeof value === 'string') {
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if(!emailRegex.test(value)) {
                errors[field.name] =  field.validation.customErrorMessage || 'Please provide a valid email address.';
                continue;
            }
        }

        // URL Validation
        if (field.type === 'url' && typeof value === 'string') {
            try {
                new URL(value);
            } catch {
                errors[field.name] = field.validation.customErrorMessage || 'Please provide a valid URL.';
                continue;
            }
        }

        // String length & pattern validation
        if (typeof value === 'string' && field.type !== 'number') {
            if (field.validation.min !== undefined && value.length < field.validation.min) {
                errors[field.name] = field.validation.customErrorMessage || `${field.label} must be atleast ${field.validation.min} characters.`;
                continue;
            }
            if (field.validation.max !== undefined && value.length > field.validation.max) {
                errors[field.name] = field.validation.customErrorMessage || `${field.label} must be at most ${field.validation.max} characters.`;
                continue;
            }
            if (field.validation.pattern) {
                const regex = new RegExp(field.validation.pattern);
                if (!regex.test(value)) {
                    errors[field.name] = field.validation.customErrorMessage || `${field.label} format is invalid.`;
                    continue;
                }
            }
        }

        // Number Validation
        if (field.type === 'number') {
            const num = Number(value);
            if(isNaN(num)) {
                errors[field.name] = `${field.label} must be a number.`;
                continue;
            }
            if(field.validation.min !== undefined && num < field.validation.min) {
                errors[field.name] = `Value cannot be less than ${field.validation.min}.`;
                continue;
            }
            if(field.validation.max !== undefined && num > field.validation.max) {
                errors[field.name] = `Value cannot be greater than ${field.validation.max}.`;
                continue;
            }
        }

        cleanedData[field.name] = value;
    }

    return {
        isValid: Object.keys(errors).length === 0,
        errors,
        cleanedData,
        isSpam: false,
    };
}