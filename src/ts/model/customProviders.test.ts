import { describe, expect, it, vi } from 'vitest'

vi.mock('src/ts/storage/database.svelte', () => ({
    getDatabase: () => ({ customProviders: [] }),
}))

import {
    getAnthropicEndpoint,
    getGeminiBaseUrl,
    getOpenAIEndpoint,
    getProviderModelsUrl,
    getProviderModelsUrlCandidates,
    getProviderRequestUrl,
    makeProviderModelId,
    parseProviderModelId,
    parseProviderModelsResponse,
    type CustomProvider,
} from './customProviders'

function provider(partial: Partial<CustomProvider>): CustomProvider {
    return {
        id: 'p1',
        name: 'Test Relay',
        type: 'openai',
        baseUrl: '',
        key: 'sk-test',
        modelIds: [],
        extraParams: '',
        ...partial,
    }
}

describe('provider endpoint building', () => {
    it('appends /v1/chat/completions to a bare host', () => {
        expect(getOpenAIEndpoint(provider({ baseUrl: 'https://api.example.com' })))
            .toBe('https://api.example.com/v1/chat/completions')
    })

    it('keeps an existing version segment', () => {
        expect(getOpenAIEndpoint(provider({ baseUrl: 'https://api.example.com/v1/' })))
            .toBe('https://api.example.com/v1/chat/completions')
    })

    it('accepts a full chat completions url', () => {
        const url = 'https://api.example.com/v1/chat/completions'
        expect(getOpenAIEndpoint(provider({ baseUrl: url }))).toBe(url)
    })

    it('builds anthropic messages endpoint', () => {
        expect(getAnthropicEndpoint(provider({ baseUrl: 'https://api.example.com/v1' })))
            .toBe('https://api.example.com/v1/messages')
        expect(getAnthropicEndpoint(provider({ baseUrl: 'https://api.example.com' })))
            .toBe('https://api.example.com/v1/messages')
    })

    it('builds gemini base url with trailing slash', () => {
        expect(getGeminiBaseUrl(provider({ baseUrl: 'https://api.example.com/v1beta' })))
            .toBe('https://api.example.com/v1beta/')
        expect(getGeminiBaseUrl(provider({ baseUrl: 'https://api.example.com' })))
            .toBe('https://api.example.com/v1beta/')
    })

    it('routes request urls by provider type', () => {
        expect(getProviderRequestUrl(provider({ type: 'openai', baseUrl: 'https://x.dev/v1' })))
            .toBe('https://x.dev/v1/chat/completions')
        expect(getProviderRequestUrl(provider({ type: 'anthropic', baseUrl: 'https://x.dev/v1' })))
            .toBe('https://x.dev/v1/messages')
        expect(getProviderRequestUrl(provider({ type: 'gemini', baseUrl: 'https://x.dev/v1beta' })))
            .toBe('https://x.dev/v1beta/')
    })
})

describe('provider model listing', () => {
    it('builds openai models url with bearer auth', () => {
        const { url, headers } = getProviderModelsUrl(provider({ baseUrl: 'https://api.example.com/v1' }))
        expect(url).toBe('https://api.example.com/v1/models')
        expect(headers.Authorization).toBe('Bearer sk-test')
    })

    it('builds anthropic models url with x-api-key', () => {
        const { url, headers } = getProviderModelsUrl(provider({ type: 'anthropic', baseUrl: 'https://api.example.com' }))
        expect(url).toBe('https://api.example.com/v1/models?limit=1000')
        expect(headers['x-api-key']).toBe('sk-test')
    })

    it('builds gemini models url with key query', () => {
        const { url } = getProviderModelsUrl(provider({ type: 'gemini', baseUrl: 'https://api.example.com/v1beta' }))
        expect(url).toBe('https://api.example.com/v1beta/models?key=sk-test')
    })

    it('offers fallback model list urls when /v1 is wrong', () => {
        const urls = getProviderModelsUrlCandidates(provider({ baseUrl: 'https://api.example.com/v1' })).map((c) => c.url)
        expect(urls[0]).toBe('https://api.example.com/v1/models')
        expect(urls).toContain('https://api.example.com/models')
    })

    it('offers gemini model list variants', () => {
        const urls = getProviderModelsUrlCandidates(provider({ type: 'gemini', baseUrl: 'https://api.example.com/v1beta' })).map((c) => c.url)
        expect(urls).toContain('https://api.example.com/v1beta/models?key=sk-test')
        expect(urls).toContain('https://api.example.com/v1/models?key=sk-test')
    })

    it('parses openai-style model lists', () => {
        expect(parseProviderModelsResponse('openai', { data: [{ id: 'b' }, { id: 'a' }] })).toEqual(['a', 'b'])
    })

    it('parses gemini-style model lists', () => {
        expect(parseProviderModelsResponse('gemini', { models: [{ name: 'models/gemini-2.0' }] }))
            .toEqual(['gemini-2.0'])
    })
})

describe('provider model ids', () => {
    it('round-trips provider and model ids', () => {
        const id = makeProviderModelId('provider-1', 'gpt-4o-mini')
        expect(parseProviderModelId(id)).toEqual({ providerId: 'provider-1', modelId: 'gpt-4o-mini' })
    })

    it('rejects ids from other prefixes', () => {
        expect(parseProviderModelId('xcustom:::abc')).toBeNull()
        expect(parseProviderModelId('gpt-4o')).toBeNull()
    })
})
