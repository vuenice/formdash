export interface ClientRuntimeOptions {
    formId: string;
    submitUrl?: string;
    onSuccess?: (response:any) => void;
    onError?: (errors: Record<string, string>) => void;
}

export function initFormdashClient(options:ClientRuntimeOptions) {
    const formElement = document.getElementById(`fd-${options.formId}`) as HTMLFormElement;
    if(!formElement) return;

    const container = formElement.closest('.formdash-container') as HTMLElement;
    const submitUrl = options.submitUrl || '/api/formdash/submit';

    // 1. Gather all values currently filled in the form
    function getFormValues(): Record<string, any> {
        const values: Record<string, any> = {};
        const fieldWrappers = formElement.querySelectorAll<HTMLElement>('[data-field-id]');

        fieldWrappers.forEach((wrapper) => {
            const fieldId = wrapper.getAttribute('data-field-id');
            
            if (!fieldId) return;
            const radios = wrapper.querySelectorAll<HTMLInputElement>('input[type="radio"]');
            if (radios.length > 0) {
                const checked = wrapper.querySelector<HTMLInputElement>('input[type="radio":checked]');
                const val = checked ? checked.value : '';
                values[radios[0].name] = val;
                values[fieldId] = val;
                return;
            }

            const checkboxes = wrapper.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
            if (checkboxes.length > 0) {
                if (checkboxes.length === 1) {
                    const val = checkboxes[0].checked;
                    values[checkboxes[0].name] = val;
                    values[fieldId] = val;
                } else {
                    const selected = Array.from(checkboxes)
                        .filter((cb) => cb.checked).map((cb) => cb.value);
                    values[checkboxes[0].name] = selected;
                    values[fieldId] = selected;
                }
                return;
            }
            
            const input = wrapper.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea');
            if(input && fieldId) {
                values[input.name] = input.value;
                values[fieldId] = input.value; 
            }
        });
        return values;
    }

    function clearErrors() {
        formElement.querySelectorAll('.formdash-field.has-error').forEach((el) => el.classList.remove('has-error'));
        formElement.querySelectorAll<HTMLElement>('.field-error').forEach((el) => {
            el.textContent = '';
        });
        const formErr = formElement.querySelector<HTMLElement>('.formdash-form-error');
        if (formErr) {
            formErr.textContent = '';
            formErr.classList.add('hidden');
        }
    }

    function showErrors(errors: Record<string, string>, fallbackMessage?: string) {
        let shownAny = false;
        for (const [key, msg] of Object.entries(errors)) {
            const errEl = formElement.querySelector<HTMLElement>(`.field-error[data-error-for="${key}"]`);
            if (errEl) {
                errEl.textContent = msg;
                errEl.closest('.formdash-field')?.classList.add('has-error');
                shownAny = true;
            }
        }

        if (!shownAny || errors._general) {
            const formErr = formElement.querySelector<HTMLElement>('.formdash-form-error');
            if (formErr) {
                formErr.textContent = errors._general || fallbackMessage || 'Submission Failed. Please check your entries.';
                formErr.classList.remove('hidden');
            }
        }
    }

    // 2. Submit via AJAX
    formElement.addEventListener('submit', async (e) => {
        e.preventDefault();
        clearErrors();
        const submitBtn = formElement.querySelector<HTMLButtonElement>('button[type="submit"]');
        const originalText = submitBtn ? submitBtn.textContent : 'Submit';
        if(submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = 'Submitting...';
        }

        try {
            const payload = getFormValues();
            const response = await fetch(submitUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    formId: options.formId,
                    data: payload,
                    _fd_hp: (formElement.querySelector('input[name="_fd_hp"]') as HTMLInputElement)?.value || '',
                }),
            });

            const resData = await response.json();

            if(response.ok && resData.success) {
                const successBox = container.querySelector<HTMLElement>('.formdash-success');
                formElement.classList.add('hidden');
                successBox?.classList.remove('hidden');
                if(options.onSuccess) options.onSuccess(resData);
            } else {
                const errors = (resData.errors || {}) as Record<string, string>;
                showErrors(errors, resData.message);
                if (options.onError) options.onError(errors)
            }
        } catch (err) {
            showErrors({} ,'Network error submitting form. Please try again.');
        } finally {
            if(submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = originalText;
            }
        }
    });
}