import type { FormDefinition } from "../types/index.js";

// 1. Default: 1-Click Basic Contact Form (Zero Friction)
export const basicContactForm: FormDefinition = {
    id: 'form_basic_contact',
    slug: 'contact-us',
    title: 'Contact Us',
    status: 'published',
    isMultiStep: false,
    steps: [],
    fields: [
        {
            id: 'fld_name',
            type: 'text',
            name: 'name',
            label: 'Your Name',
            placeholder: 'John Doe',
            width: 'full',
            validation: { required: true },
        },
        {
            id: 'fld_email',
            type: 'email',
            name: 'email',
            label: 'Email Address',
            placeholder: 'john@example.com',
            width: 'full',
            validation: { required: true },
        },
        {
            id: 'fld_message',
            type: 'textarea',
            name: 'message',
            label: 'Message',
            placeholder: 'How can we help you?',
            width: 'full',
            validation: { required: true },
          },
    ],
    rules: [],
    settings: {
        submitButtonText: 'Send Message',
        successMessage: 'Thanks for reaching out! We will get back to you shortly.',
        enableHoneypot: true,
        enableTurnstile: false,
    },
};

// 2. Template: Lead Qualification
export const leadGenTemplate: FormDefinition = {
    id: 'form_lead_gen',
    slug: 'get-quote',
    title: 'Project Estimate & Lead Gen',
    status: 'published',
    isMultiStep: false,
    steps: [],
    fields: [
        {
            id: 'fld_lead_name',
            type: 'text',
            name: 'full_name',
            label: 'Full Name',
            width: 'half',
            validation: { required: true },
        },
        {
            id: 'fld_lead_email',
            type: 'email',
            name: 'email',
            label: 'Work Email',
            width: 'half',
            validation: { required: true },
        },
        {
            id: 'fld_lead_service',
            type: 'select',
            name: 'service_type',
            label: 'Service Needed',
            width: 'full',
            options: [
                { label: 'Standard Web Development', value: 'standard' },
                { label: 'Enterprise Custom Migration', value: 'enterprise' },
            ],
            validation: { required: true },
        },
        {
            id: 'fld_event_registration',
            type: 'text',
            name: 'event_registration',
            label: 'Event Registration',
            width: 'full',
            validation: { required: true },
        },
    ],
    rules: [],
    settings: {
        submitButtonText: 'Register Event',
        successMessage: 'Event Registration request has been received.',
        enableHoneypot: true,
        enableTurnstile: false,
    },
};

// 3. Feedback Template
export const feedbackTemplate: FormDefinition = {
    id: 'form_feedback',
    slug: 'feedback',
    title: 'Feedback & Rating',
    status: 'published',
    isMultiStep: false,
    steps: [],
    fields: [
        {
            id: 'fld_feedback_name',
            type: 'text',
            name: 'full_name',
            label: 'Full Name',
            width: 'half',
            validation: { required: true },
        },
        {
            id: 'fld_rating',
            type: 'radio',
            name: 'rating',
            label: 'Rating',
            width: 'third',
            options:[
               { label: '1', value: 'poor' },
               { label: '2', value: 'fair' },
               { label: '3', value: 'Average' },
               { label: '4', value: 'good' },
               { label: '5', value: 'Excellent' },
            ],
            validation: { required: false },
        },
        {
            id: 'fld_comments',
            type: 'textarea',
            name: 'comments',
            label: 'Comments',
            width: 'full',
            validation: { required: false },
        }
    ],
    rules: [],
    settings: {
        submitButtonText: 'Submit Feedback',
        successMessage: 'Your feedback has been successfully submitted.',
        enableHoneypot: true,
        enableTurnstile: false,
    }
}

export const BUILTIN_TEMPLATES = {
    basic_contact: {
        key: 'basic_contact' as const,
        label: 'Basic Contact',
        description: 'Simple name, email & message form.',
        form: basicContactForm,
    },
    lead_gen: {
        key: 'lead_gen' as const,
        label: 'Lead Gen',
        description: 'Smart quote form with conditional logic.',
        form: leadGenTemplate,
    },
    feedback: {
        key: 'feedback' as const,
        label: 'Feedback & Rating',
        description: 'Collect customer ratings & comments.',
        form: feedbackTemplate,
    },
};

export type TemplateKey = keyof typeof BUILTIN_TEMPLATES;