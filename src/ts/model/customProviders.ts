import { getDatabase } from '../storage/database.svelte'
import {
    LLMFlags,
    LLMFormat,
    LLMProvider,
    LLMTokenizer,
    ClaudeParameters,
    type LLMModel,
} from './types'

/**
 * Custom provider ("中转站" / relay station) support.
 *
 * A custom provider is stored in `db.customProviders` with a base URL, an API
 * key and a list of model ids. Models are exposed to the rest of the app as
 * `xprovider:::<providerId>:::<modelId>` ids, which `getModelInfo` resolves on
 * demand and `requestModel` routes with the provider's endpoint / key.
 */
export const PROVIDER_MODEL_PREFIX = 'xprovider:::'

export type CustomProviderType = 'openai' | 'anthropic' | 'gemini'

export interface CustomProvider {
    id: string
    name: string
    type: CustomProviderType
    baseUrl: string
    key: string
    modelIds: string[]
    extraParams?: string
}

export function normalizeBaseUrl(raw: string): string {
    let base = (raw ?? '').trim()
    if (!base) {
        return ''
    }
    if (!/^https?:\/\//i.test(base)) {
        base = 'https://' + base
    }
    return base.replace(/\/+$/, '')
}

function looksVersioned(base: string): boolean {
    return /\/v\d+[a-zA-Z0-9.]*$/i.test(base)
}

/** `header::Name=value` lines from provider extra params, used for model listing. */
function getExtraHeaders(provider: CustomProvider): Record<string, string> {
    const headers: Record<string, string> = {}
    for (const line of (provider.extraParams ?? '').split('\n')) {
        const split = line.indexOf('=')
        if (split <= 0) {
            continue
        }
        const key = line.slice(0, split).trim()
        const value = line.slice(split + 1).trim()
        if (key.startsWith('header::') && value && value !== '{{none}}') {
            headers[key.slice('header::'.length)] = value
        }
    }
    return headers
}

/** Full OpenAI compatible chat completions endpoint. */
export function getOpenAIEndpoint(provider: CustomProvider): string {
    const base = normalizeBaseUrl(provider.baseUrl)
    if (!base) {
        return ''
    }
    if (base.endsWith('/chat/completions')) {
        return base
    }
    if (looksVersioned(base)) {
        return base + '/chat/completions'
    }
    return base + '/v1/chat/completions'
}

/** Full Anthropic messages endpoint. */
export function getAnthropicEndpoint(provider: CustomProvider): string {
    const base = normalizeBaseUrl(provider.baseUrl)
    if (!base) {
        return ''
    }
    if (base.endsWith('/messages')) {
        return base
    }
    if (looksVersioned(base)) {
        return base + '/messages'
    }
    return base + '/v1/messages'
}

/** Gemini API root, always ending with a slash (used as customURL base). */
export function getGeminiBaseUrl(provider: CustomProvider): string {
    let base = normalizeBaseUrl(provider.baseUrl)
    if (!base) {
        return ''
    }
    if (base.endsWith('/chat/completions')) {
        base = base.slice(0, -'/chat/completions'.length)
    }
    if (looksVersioned(base)) {
        return base + '/'
    }
    return base + '/v1beta/'
}

/** URL passed as `customURL` for the request layer. */
export function getProviderRequestUrl(provider: CustomProvider): string {
    switch (provider.type) {
        case 'anthropic':
            return getAnthropicEndpoint(provider)
        case 'gemini':
            return getGeminiBaseUrl(provider)
        default:
            return getOpenAIEndpoint(provider)
    }
}

/** URL + headers used to list the provider's models. */
export function getProviderModelsUrl(provider: CustomProvider): { url: string; headers: Record<string, string> } {
    const key = (provider.key ?? '').trim()
    const extraHeaders = getExtraHeaders(provider)

    if (provider.type === 'anthropic') {
        let base = normalizeBaseUrl(provider.baseUrl)
        if (base.endsWith('/messages')) {
            base = base.slice(0, -'/messages'.length)
        }
        if (!looksVersioned(base)) {
            base += '/v1'
        }
        return {
            url: base + '/models?limit=1000',
            headers: {
                'x-api-key': key,
                'anthropic-version': '2023-06-01',
                'anthropic-dangerous-direct-browser-access': 'true',
                ...extraHeaders,
            },
        }
    }

    if (provider.type === 'gemini') {
        return {
            url: getGeminiBaseUrl(provider) + 'models?key=' + encodeURIComponent(key),
            headers: { ...extraHeaders },
        }
    }

    let base = normalizeBaseUrl(provider.baseUrl)
    if (base.endsWith('/chat/completions')) {
        base = base.slice(0, -'/chat/completions'.length)
    }
    if (!looksVersioned(base)) {
        base += '/v1'
    }
    return {
        url: base + '/models',
        headers: {
            ...(key ? { Authorization: 'Bearer ' + key } : {}),
            ...extraHeaders,
        },
    }
}

/** Alternate URLs to try when listing models (relays disagree on `/v1`). */
export function getProviderModelsUrlCandidates(provider: CustomProvider): { url: string; headers: Record<string, string> }[] {
    const candidates: { url: string; headers: Record<string, string> }[] = []
    const push = (url: string, headers: Record<string, string>) => {
        if (url && !candidates.some((candidate) => candidate.url === url)) {
            candidates.push({ url, headers })
        }
    }

    const primary = getProviderModelsUrl(provider)
    push(primary.url, primary.headers)

    const base = normalizeBaseUrl(provider.baseUrl)
    if (base) {
        if (provider.type === 'gemini') {
            const origin = base.match(/^https?:\/\/[^/]+/)?.[0]
            if (origin) {
                const key = encodeURIComponent((provider.key ?? '').trim())
                push(origin + '/v1beta/models?key=' + key, primary.headers)
                push(origin + '/v1/models?key=' + key, primary.headers)
            }
        } else {
            const root = base.replace(/\/chat\/completions$/, '').replace(/\/messages$/, '')
            push(root + '/models', primary.headers)
            const withoutVersion = root.replace(/\/v\d+[a-zA-Z0-9.]*$/i, '')
            if (withoutVersion && withoutVersion !== root) {
                push(withoutVersion + '/models', primary.headers)
            }
        }
    }

    return candidates
}

/** Parse a `/models` response of any supported provider type into model ids. */
export function parseProviderModelsResponse(type: CustomProviderType, json: any): string[] {
    const ids = new Set<string>()
    if (!json) {
        return []
    }

    if (type === 'gemini') {
        for (const model of json?.models ?? []) {
            const name = typeof model === 'string' ? model : model?.name
            if (name) {
                ids.add(String(name).replace(/^models\//, ''))
            }
        }
        return [...ids].sort()
    }

    const list = Array.isArray(json) ? json : (json?.data ?? json?.models ?? [])
    for (const model of list) {
        const id = typeof model === 'string' ? model : (model?.id ?? model?.name)
        if (id) {
            ids.add(String(id))
        }
    }
    return [...ids].sort()
}

export function makeProviderModelId(providerId: string, modelId: string): string {
    return `${PROVIDER_MODEL_PREFIX}${providerId}:::${modelId}`
}

export function parseProviderModelId(id: string): { providerId: string; modelId: string } | null {
    if (!id?.startsWith(PROVIDER_MODEL_PREFIX)) {
        return null
    }
    const rest = id.slice(PROVIDER_MODEL_PREFIX.length)
    const split = rest.indexOf(':::')
    if (split === -1) {
        return null
    }
    return {
        providerId: rest.slice(0, split),
        modelId: rest.slice(split + 3),
    }
}

export function getCustomProviders(): CustomProvider[] {
    try {
        return (getDatabase()?.customProviders ?? []) as CustomProvider[]
    } catch {
        return []
    }
}

export function findProviderModel(id: string): { provider: CustomProvider; modelId: string } | null {
    const parsed = parseProviderModelId(id)
    if (!parsed) {
        return null
    }
    const provider = getCustomProviders().find((p) => p?.id === parsed.providerId)
    if (!provider) {
        return null
    }
    return { provider, modelId: parsed.modelId }
}

export function buildProviderModelInfo(id: string, provider: CustomProvider, modelId: string): LLMModel {
    const name = `${provider.name || 'Provider'} / ${modelId}`
    const base: LLMModel = {
        id,
        name,
        shortName: modelId,
        fullName: name,
        internalID: modelId,
        provider: LLMProvider.AsIs,
        format: LLMFormat.OpenAICompatible,
        flags: [LLMFlags.hasFullSystemPrompt, LLMFlags.hasStreaming, LLMFlags.hasImageInput],
        parameters: ['temperature', 'top_p', 'frequency_penalty', 'presence_penalty', 'repetition_penalty', 'min_p', 'top_a', 'top_k', 'thinking_tokens'],
        tokenizer: LLMTokenizer.Unknown,
        endpoint: getOpenAIEndpoint(provider),
    }

    if (provider.type === 'anthropic') {
        return {
            ...base,
            format: LLMFormat.Anthropic,
            flags: [LLMFlags.hasImageInput, LLMFlags.hasFirstSystemPrompt, LLMFlags.hasStreaming, LLMFlags.claudeThinking],
            parameters: [...ClaudeParameters, 'thinking_tokens'],
            tokenizer: LLMTokenizer.Claude,
            endpoint: undefined,
        }
    }

    if (provider.type === 'gemini') {
        return {
            ...base,
            format: LLMFormat.GoogleCloud,
            flags: [LLMFlags.hasImageInput, LLMFlags.hasFirstSystemPrompt, LLMFlags.hasStreaming, LLMFlags.requiresAlternateRole],
            parameters: ['temperature', 'top_k', 'top_p'],
            tokenizer: LLMTokenizer.GoogleCloud,
            endpoint: undefined,
        }
    }

    return base
}
