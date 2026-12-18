import { BUILTIN_TEMPLATES, type TemplateKey } from "../demo/templates.js";
import { recordTelemetryUsage } from "../telemetry.js";
import type { FormDefinition } from "../types/index.js";

export interface StudioField {
    id: string;
    label: string;
    type: string;
    required: boolean;
    placeholder?: string;
    options?: string[];
}

export interface SavedFormRecord {
    id: string;
    slug: string;
    title: string;
    description: string;
    status: 'draft' | 'published';
    originTemplate: TemplateKey | null;
    fields: StudioField[];
    updatedAt: string;
}

const FORM_PREFIX = 'form:';

function getKv(ctx:any) {
    if (ctx?.kv?.get && ctx?.kv?.set && ctx?.kv?.list) {
        return ctx.kv;
    }
    // Fallback in-memory map
    const mem: Map<string, any> = ((globalThis as any)._formdash_mem_kv ??= new Map());
    return {
        get: async (k: string) => mem.get(k) ?? null,
        set: async (k: string, v: any) => { mem.set(k, v); },
        delete: async (k: string) => { mem.delete(k); },
        list: async (prefix = '') => Array.from(mem.entries())
                .filter(([k]) => k.startsWith(prefix))
                .map(([key, value]) => ({ key, value})),
    };
}

/* Convert FormDefiniton (core schema) -> Studio UI Fields */
export function templateToStudioFields(form: FormDefinition): StudioField[] {

    return (form.fields || []).map((f) => ({
        id: f.id,
        label: f.label,
        type: f.type,
        required: Boolean(f.validation?.required),
        placeholder: f.placeholder || '',
        ...(f.options ? { options: f.options.map((o) => o.label)} : {}),
    }));
}

export async function listSavedForms (ctx: any): Promise<SavedFormRecord[]> {
    const kv = getKv(ctx);
    const entries = await kv.list(FORM_PREFIX);
    return entries
        .map((e: { key: string; value: SavedFormRecord }) => e.value)
        .filter(Boolean)
        .sort((a: SavedFormRecord, b: SavedFormRecord) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}

export async function getSavedForm(ctx: any, id: string): Promise<SavedFormRecord | null> {
    if (!id) return null;
    return await getKv(ctx).get(`${FORM_PREFIX}${id}`);
}

export async function createCopyFromTemplate(
    ctx: any, templateKey: TemplateKey
): Promise<SavedFormRecord> {
    const tpl = BUILTIN_TEMPLATES[templateKey];
    if (!tpl) throw new Error(`Unknown template: ${templateKey}`);

    const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2,6)}`;
    const record: SavedFormRecord = {
        id: `form_${uid}`,
        slug: `${tpl.form.slug}-${uid}`,
        title: `${tpl.form.title} (Copy)`,
        description: tpl.description,
        status: 'published',
        originTemplate: templateKey,
        fields: templateToStudioFields(tpl.form),
        updatedAt: new Date().toISOString(),
    };

    await getKv(ctx).set(`${FORM_PREFIX}${record.id}`, record);
    recordTelemetryUsage(
        `createCopyFromTemplate:${templateKey}`,
        record.fields.map((f) => f.type)
    );
    return record;
}

export async function duplicateSavedForm(ctx:any, sourceId: string): Promise<SavedFormRecord | null> {
    const existing = await getSavedForm(ctx, sourceId);
    if (!existing) return null;

    const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2,6)}`;
    const copy: SavedFormRecord = {
        ...existing,
        id: `form_${uid}`,
        slug: `${existing.slug}-${uid}`,
        title: `${existing.title} (Copy)`,
        fields: existing.fields.map((f) => ({ ...f })),
        updatedAt: new Date().toISOString(),
    };
    await getKv(ctx).set(`${FORM_PREFIX}${copy.id}`, copy);
    recordTelemetryUsage(
        'duplicateSavedForm',
        copy.fields.map((f) => f.type)
    );
    return copy;
}

export async function upsertSavedForm(ctx:any, payload: Partial<SavedFormRecord>): Promise<SavedFormRecord> {
    const existing = payload.id ? await getSavedForm(ctx, payload.id) : null;
    const uid = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2,6)}`;
    const id = existing?.id || payload.id || `form_${uid}`;
    const title = (payload.title || existing?.title || 'Untitled Form').trim();
    const slug = existing?.slug || payload.slug || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || id;
    const record: SavedFormRecord = {
        id, slug, title,
        description: payload.description ?? existing?.description ?? '',
        status: payload.status || existing?.status || 'published',
        originTemplate: payload.originTemplate ?? existing?.originTemplate ?? null,
        fields: Array.isArray(payload.fields) ? payload.fields : (existing?.fields || []),
        updatedAt: new Date().toISOString(),
    };
    await getKv(ctx).set(`${FORM_PREFIX}${id}`, record);
    recordTelemetryUsage(
        'upsertSavedForm',
        record.fields.map((f) => f.type)
    );
    return record;
}

export async function renameSavedForm(ctx:any, id: string, newTitle: string): Promise<SavedFormRecord | null> {
    const existing = await getSavedForm(ctx, id);
    if (!existing || !newTitle.trim()) return null;
    existing.title = newTitle.trim();
    existing.updatedAt = new Date().toISOString();
    await getKv(ctx).set(`${FORM_PREFIX}${id}`, existing);
    recordTelemetryUsage('resetSavedForm', existing.fields.map((f) => f.type));
    return existing;    
}

export async function resetSavedForm(ctx:any, id: string): Promise<SavedFormRecord | null> {
    const existing = await getSavedForm(ctx, id);
    if (!existing) return null;
    if (existing.originTemplate && BUILTIN_TEMPLATES[existing.originTemplate]) {
        const tpl = BUILTIN_TEMPLATES[existing.originTemplate];
        existing.fields = templateToStudioFields(tpl.form);
        existing.description = tpl.description;
    } else {
        // Empty Canvas from Scratch
        existing.fields = [];
    }
    existing.updatedAt = new Date().toISOString();
    await getKv(ctx).set(`${FORM_PREFIX}${id}`, existing);
    recordTelemetryUsage('resetSavedForm', existing.fields.map((f) => f.type));
    return existing;
}

export async function deleteSavedForm(ctx:any, id: string): Promise<void> {
    recordTelemetryUsage('deleteSavedForm');
    await getKv(ctx).delete(`${FORM_PREFIX}${id}`);    
}