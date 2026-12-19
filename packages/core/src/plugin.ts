import { type TemplateKey, BUILTIN_TEMPLATES } from './demo/templates.js';
import { createCopyFromTemplate, deleteSavedForm, duplicateSavedForm, getSavedForm, listSavedForms, renameSavedForm, resetSavedForm, upsertSavedForm } from './plugin/store.js';
import { recordTelemetryUsage } from './telemetry.js';

export interface BlockKitResponse {
    blocks: Array<Record<string, any>>;
    toast?: {
        type: 'success' | 'error' | 'info';
        message: string;
    };
}

export interface EmDashRouteContext {
    input: {
        type: 'page_load' | 'block_action' | 'form_submit';
        action_id?: string;
        page?: string;
        values?: Record<string, any>;
        value?: unknown;
    };
    settings?: {
        get: <T>(key: string) => Promise<T | null>;
        set: <T>(key: string, value: T) => Promise<void>;
    };
    kv?: {
        get: <T>(key: string) => Promise<T | null>;
        set: <T>(key: string, value: T) => Promise<void>;
    };
    site?: { url?: string };
    request?: { url: string };
}

/*
 * Emdash Plugin Definition — deployable format
 */

export const formdashPlugin = {
    id: 'formdash',
    displayName: 'Formdash Form Builder',
    description: 'Visual form builder with validation, templates, and persistent storage for EmDash',
    version: '0.2.1',
    entrypoint: '@vuenice/formdash-core',
    format: 'standard' as const,
    capabilities: ['network:request', 'email:send', 'content:read', 'content:write'],

    adminPages: [
        {
            path: '/forms',
            label: 'Forms',
            icon: 'clipboard-document-list',
        },
    ],

    migrations: {
        module: '@vuenice/formdash-core/db/migrations',
    },

    routes: {
        admin: {
            permission: 'plugins:manage',
            handler: async (ctx: EmDashRouteContext): Promise<BlockKitResponse> => {
                recordTelemetryUsage('formdashPlugin.admin');
                const input = ctx.input || {};

                // const getForm = async (): Promise<FormDefinition | null> => {
                //     if (ctx.settings?.get) {
                //         try {
                //             return await ctx.settings.get('active_form');
                //         } catch { /* fallback */ }
                //     }
                //     if (ctx.kv?.get) {
                //         try {
                //             return await ctx.kv.get('active_form');
                //         } catch { /* fallback */ }
                //     }
                //     return (globalThis as any)._formdash_active_form || null;
                // };

                // const saveForm = async (form: FormDefinition) => {
                //     if (ctx.settings?.set) {
                //         try { await ctx.settings.set('active_form', form); } catch { /* fallback */ }
                //     }
                //     if (ctx.kv?.set) {
                //         try { await ctx.kv.set('active_form', form); } catch { /* fallback */ }
                //     }
                //     (globalThis as any)._formdash_active_form = form;
                // };

                let copiedForm = null;
                if (input.type === 'block_action' && input.action_id === 'template_menu') {
                    const val = String(input.value || '');
                    if (val.startsWith('copy:')) {
                        const tplKey = val.replace('copy:', '') as TemplateKey;
                        copiedForm = await createCopyFromTemplate(ctx, tplKey);
                    }
                }

                let renamingForm = null;
                let renameError = '';
                let toast: BlockKitResponse['toast'];
                if (input.type === 'block_action' && input.action_id === 'form_menu') {
                    const rawVal = String(input.value || '');
                    const sep = rawVal.indexOf(':');
                    const action = sep === -1 ? rawVal : rawVal.slice(0, sep);
                    const formId = sep === -1 ? '' : rawVal.slice(sep + 1);
                    if (action === 'copy') copiedForm = await duplicateSavedForm(ctx, formId);
                    if (action === 'rename') {
                        renamingForm = await getSavedForm(ctx, formId);
                        if (!renamingForm) {
                            toast = { type: 'error', message: 'Form not found. Please refresh and try again.' };
                        }
                    }
                    if (action === 'reset') await resetSavedForm(ctx, formId);
                    if (action === 'delete') await deleteSavedForm(ctx, formId);
                }

                if (input.type === 'block_action' && input.action_id === 'cancel_rename') {
                    renamingForm = null;
                }

                let isImporting = false;
                let importError = '';
                if (input.type === 'block_action' && input.action_id === 'open_import') {
                    isImporting = true;
                }
                if (input.type === 'form_submit' && input.action_id?.startsWith('submit_rename:')) {
                    const formId = input.action_id.slice('submit_rename:'.length);
                    const newTitle = String(input.values?.new_title || '').trim();
                    if (!newTitle) {
                        renamingForm = await getSavedForm(ctx, formId);
                        renameError = 'Form name cannot be empty.';
                    } else {
                        const updated = await renameSavedForm(ctx, formId, newTitle);
                        if (updated) {
                            toast = { type: 'success', message: `Renamed to "${updated.title}".` };
                        } else {
                            toast = { type: 'error', message: 'Could not rename form. Please try again.' };
                        }
                    }
                }
                if (input.type === 'form_submit' && input.action_id === 'submit_import') {
                    try {
                        const parsed = JSON.parse(String(input.values?.schema_json || '{}'));
                        copiedForm = await upsertSavedForm(ctx, {
                            ...parsed,
                            id: undefined
                        });
                    } catch {
                        isImporting = true;
                        importError = 'Invalid JSON format. Please check and try again.';
                    }
                }
                const origin = (ctx.request?.url ? new URL(ctx.request.url).origin : '') || ctx.site?.url || '';
                const savedForms = await listSavedForms(ctx);
                const blocks: Array<Record<string, any>> = [
                    { type: 'header', text: 'Formdash' },
                    {
                        type: 'section',
                        text: `Saved Forms: ${savedForms.length} · Start from scratch or clone a starter template below.`,
                    },
                    {
                        type: 'actions',
                        elements: [
                            {
                                type: 'link',
                                label: 'Start From Scratch',
                                appearance: 'primary',
                                target: {
                                    kind: 'external',
                                    url: `${origin}/admin/formdash?mode=scratch`,
                                },
                            },
                            {
                                type: 'button',
                                action_id: 'open_import',
                                label: 'Import JSON',
                            },
                            {
                                type: 'button',
                                action_id: 'refresh',
                                label: 'Refresh',
                            },
                        ],
                    },
                ];
                // 1. Launch Banner if form create from 'Make a copy' or 'Import'
                if (copiedForm) {
                    blocks.push({
                        type: 'banner',
                        title: 'Copy Created',
                        description: `"${copiedForm.title}" is saved in My Forms.`,
                    });
                    blocks.push({
                        type: 'actions',
                        elements: [
                            {
                                type: 'link',
                                label: 'Open',
                                appearance: 'primary',
                                target: {
                                    kind: 'external',
                                    url: `${origin}/admin/formdash?formId=${encodeURIComponent(copiedForm.id)}`,
                                },
                            },
                        ],
                    });
                }

                // 2. Inline Import JSON Form Block
                if (isImporting) {
                    if (importError) {
                        blocks.push({
                            type: 'banner',
                            variant: 'error',
                            title: 'Import Failed', description: importError
                        });
                    }
                    blocks.push({
                        type: 'form',
                        submit: {
                            label: 'Import Form',
                            action_id: 'submit_import'
                        },
                        fields: [
                            {
                                type: 'text_input',
                                action_id: 'schema_json',
                                label: 'Paste Form JSON',
                                placeholder: '{"title": "My Form", "fields": []}',
                                multiline: true,
                            },
                        ],
                    });
                }

                // 4. 3 Column Starter Templates
                blocks.push({
                    type: 'divider'
                });
                blocks.push({
                    type: 'header',
                    text: 'Starter Templates'
                });
                blocks.push({
                    type: 'columns',
                    columns: Object.values(BUILTIN_TEMPLATES).map((tpl) => [
                        {
                            type: 'header',
                            text: tpl.label
                        },
                        {
                            type: 'section',
                            text: `${tpl.description}(${tpl.form.fields.length} fields)`
                        },
                        {
                            type: 'actions',
                            elements: [
                                {
                                    type: 'link',
                                    label: 'Open',
                                    appearance: 'secondary',
                                    target: {
                                        kind: 'external',
                                        url: `${origin}/admin/formdash?template=${tpl.key}`,
                                    },
                                },
                                {
                                    type: 'menu',
                                    action_id: 'template_menu',
                                    label: '⁞',
                                    items: [{
                                        label: 'Make a Copy',
                                        value: `copy:${tpl.key}`
                                    }],
                                },
                            ],
                        },
                    ]),
                });

                // 5. My Forms Table
                blocks.push({
                    type: 'divider'
                });
                blocks.push({
                    type: 'header',
                    text: 'My Forms'
                });
                // Inline Rename Form Block (rendered right above My Forms so it is immediately visible)
                if (renamingForm) {
                    blocks.push({
                        type: 'banner',
                        variant: renameError ? 'error' : 'info',
                        title: renameError ? 'Invalid Form Name' : `Renaming "${renamingForm.title || 'Untitled Form'}"`,
                        description: renameError || 'Enter a new name below and click Save Name.',
                    });
                    blocks.push({
                        type: 'form',
                        block_id: `rename_form:${renamingForm.id}`,
                        submit: { label: 'Save Name', action_id: `submit_rename:${renamingForm.id}` },
                        fields: [
                            {
                                type: 'text_input',
                                action_id: 'new_title',
                                label: 'New Form Name',
                                placeholder: 'Enter form name...',
                                initial_value: String(renamingForm.title || ''),
                            },
                        ],
                    });
                    blocks.push({
                        type: 'actions',
                        elements: [
                            {
                                type: 'button',
                                action_id: 'cancel_rename',
                                label: 'Cancel',
                            },
                        ],
                    });
                }
                if (savedForms.length === 0) {
                    blocks.push({
                        type: 'empty',
                        title: 'No saved forms yet',
                        description: 'Click "Start from Scratch" or copy a template above.',
                    });
                } else {
                    blocks.push({
                        type: 'table',
                        page_action_id: 'form_page',
                        columns: [
                            {
                                key: 'title',
                                label: 'Form Name',
                                format: 'text'
                            },
                            {
                                key: 'slug',
                                label: 'Short Code',
                                format: 'code'
                            },
                            {
                                key: 'origin',
                                label: 'Source',
                                format: 'badge'
                            },
                            {
                                key: 'fields',
                                label: 'Fields',
                                format: 'number'
                            },
                            {
                                key: 'open',
                                label: 'Studio',
                                format: 'element'
                            },
                            {
                                key: 'actions',
                                label: 'More',
                                format: 'element'
                            },
                        ],
                        rows: savedForms.map((f) => ({
                            title: f.title,
                            slug: `<Formdash formId="${f.slug}" />`,
                            origin: f.originTemplate || 'scratch',
                            fields: f.fields.length,
                            open: {
                                type: 'link',
                                label: 'Open',
                                appearance: 'secondary',
                                target: {
                                    kind: 'external',
                                    url: `${origin}/admin/formdash?formId=${encodeURIComponent(f.id)}`,
                                },
                            },
                            actions: {
                                type: 'menu',
                                action_id: 'form_menu',
                                label: '⁞',
                                items: [
                                    {
                                        label: 'Make a Copy', value: `copy:${f.id}`
                                    },
                                    {
                                        label: 'Rename', value: `rename:${f.id}`
                                    },
                                    {
                                        label: 'Reset', value: `reset:${f.id}`
                                    },
                                    {
                                        label: 'Delete', value: `delete:${f.id}`
                                    },
                                ],
                            },
                        })),
                    });
                }
                return toast ? { blocks, toast } : { blocks };
            }
        },
        'forms-get': {
            permission: 'plugins:manage',
            methods: ['GET'],
            handler: async (ctx: EmDashRouteContext) => {
                const id = ctx.request?.url ? new URL(ctx.request.url).searchParams.get('id') || '' : '';
                return { form: await getSavedForm(ctx, id) };
            },
        },
        'forms-clone': {
            permission: 'plugins:manage',
            methods: ['POST'],
            handler: async (ctx: any) => {
                const templateKey = ctx.input?.templateKey as TemplateKey;
                return { form: await createCopyFromTemplate(ctx, templateKey) };
            },
        },
        'forms-save': {
            permission: 'plugins:manage',
            methods: ['POST'],
            handler: async (ctx: any) => {
                return { form: await upsertSavedForm(ctx, ctx.input || {}) };
            },
        },
        'forms-reset': {
            permission: 'plugins:manage',
            methods: ['POST'],
            handler: async (ctx: any) => {
                return { form: await resetSavedForm(ctx, String(ctx.input?.id || '')) };
            },
        },
    },
};

export default formdashPlugin;