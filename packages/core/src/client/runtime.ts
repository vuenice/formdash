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
            const input = wrapper.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea');
            if(input && fieldId) {
                values[input.name] = input.value;
                values[fieldId] = input.value; 
            }
        });
        return values;
    }

    // 2. Submit via AJAX
    formElement.addEventListener('submit', async (e) => {
        e.preventDefault();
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
                alert(resData.message || 'Submission failed. Please check your entries.');
            }
        } catch (err) {
            alert('Network error submitting form. Please try again.');
        } finally {
            if(submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = originalText;
            }
        }
    });
}