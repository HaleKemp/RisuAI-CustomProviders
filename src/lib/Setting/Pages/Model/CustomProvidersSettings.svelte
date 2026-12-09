<script lang="ts">
    import { DBState } from 'src/ts/stores.svelte';
    import { language } from 'src/lang';
    import Button from 'src/lib/UI/GUI/Button.svelte';
    import TextInput from 'src/lib/UI/GUI/TextInput.svelte';
    import TextAreaInput from 'src/lib/UI/GUI/TextAreaInput.svelte';
    import SelectInput from 'src/lib/UI/GUI/SelectInput.svelte';
    import OptionInput from 'src/lib/UI/GUI/OptionInput.svelte';
    import CheckInput from 'src/lib/UI/GUI/CheckInput.svelte';
    import { PlusIcon, TrashIcon, RefreshCwIcon, ChevronDown, ChevronUp, ArrowUp, ArrowDown } from '@lucide/svelte';
    import { v4 } from 'uuid';
    import { globalFetch } from 'src/ts/globalApi.svelte';
    import {
        type CustomProvider,
        type CustomProviderType,
        getProviderModelsUrlCandidates,
        getProviderRequestUrl,
        parseProviderModelsResponse,
    } from 'src/ts/model/customProviders';

    let opened = $state<string | null>(null);
    let loading = $state<string | null>(null);
    let errors = $state<Record<string, string>>({});
    let available = $state<Record<string, string[]>>({});
    let manual = $state<Record<string, string>>({});
    let showKey = $state<Record<string, boolean>>({});

    const providers = $derived((DBState.db.customProviders ?? []) as CustomProvider[]);

    function addProvider() {
        if (!DBState.db.customProviders) {
            DBState.db.customProviders = [];
        }
        const provider: CustomProvider = {
            id: v4(),
            name: '',
            type: 'openai',
            baseUrl: '',
            key: '',
            modelIds: [],
            extraParams: '',
        };
        DBState.db.customProviders.push(provider);
        opened = provider.id;
    }

    function removeProvider(index: number) {
        if (!DBState.db.customProviders[index]) return;
        const id = DBState.db.customProviders[index].id;
        DBState.db.customProviders.splice(index, 1);
        if (opened === id) opened = null;

        const prefix = `xprovider:::${id}:::`;
        if ((DBState.db.aiModel ?? '').startsWith(prefix)) DBState.db.aiModel = '';
        if ((DBState.db.subModel ?? '').startsWith(prefix)) DBState.db.subModel = '';
        const separate = DBState.db.seperateModels;
        if (separate) {
            for (const key of ['memory', 'emotion', 'translate', 'otherAx'] as const) {
                if ((separate[key] ?? '').startsWith(prefix)) separate[key] = '';
            }
        }
    }

    function moveProvider(index: number, offset: number) {
        const list = DBState.db.customProviders;
        const target = index + offset;
        if (target < 0 || target >= list.length) return;
        const temp = list[index];
        list[index] = list[target];
        list[target] = temp;
        DBState.db.customProviders = list;
    }

    function setProviderType(provider: CustomProvider, value: string) {
        provider.type = value as CustomProviderType;
    }

    function safeJson(text: string): any {
        try {
            return text ? JSON.parse(text) : null;
        } catch {
            return null;
        }
    }

    async function fetchModels(provider: CustomProvider) {
        errors = { ...errors, [provider.id]: '' };
        if (!provider.baseUrl?.trim()) {
            errors = { ...errors, [provider.id]: 'Base URL is empty' };
            return;
        }
        loading = provider.id;
        const failures: string[] = [];
        for (const candidate of getProviderModelsUrlCandidates(provider)) {
            // 1) Relays that allow CORS: direct fetch first, so model listing does not depend on the hub proxy.
            try {
                const direct = await fetch(candidate.url, {
                    method: 'GET',
                    headers: candidate.headers,
                    signal: AbortSignal.timeout(15000),
                });
                const text = await direct.text();
                if (direct.ok) {
                    const models = parseProviderModelsResponse(provider.type, safeJson(text));
                    if (models.length > 0) {
                        available[provider.id] = models;
                        loading = null;
                        return;
                    }
                    failures.push(`${candidate.url} → response contains no models`);
                    continue;
                }
                failures.push(`${candidate.url} → HTTP ${direct.status} ${text.slice(0, 160)}`);
            } catch (e) {
                failures.push(`${candidate.url} → ${(e as Error)?.message ?? e}`);
            }

            // 2) Fall back to the app proxy (Tauri native fetch / hub / local node proxy).
            try {
                const res = await globalFetch(candidate.url, {
                    method: 'GET',
                    headers: { ...candidate.headers },
                    requestTimeoutMs: 20000,
                    noCache: true,
                });
                if (res.ok) {
                    const models = parseProviderModelsResponse(provider.type, res.data);
                    if (models.length > 0) {
                        available[provider.id] = models;
                        loading = null;
                        return;
                    }
                    failures.push(`${candidate.url} (proxy) → response contains no models`);
                    continue;
                }
                failures.push(`${candidate.url} (proxy) → HTTP ${res.status} ${String(res.data ?? '').slice(0, 160)}`);
            } catch (e) {
                failures.push(`${candidate.url} (proxy) → ${(e as Error)?.message ?? e}`);
            }
        }
        errors = { ...errors, [provider.id]: failures.join('\n') };
        loading = null;
    }

    function toggleModel(provider: CustomProvider, model: string, check: boolean) {
        if (check) {
            if (!provider.modelIds.includes(model)) {
                provider.modelIds.push(model);
            }
        } else {
            provider.modelIds = provider.modelIds.filter((m) => m !== model);
        }
    }

    function selectAll(provider: CustomProvider) {
        const all = [...new Set([...(available[provider.id] ?? []), ...provider.modelIds])];
        provider.modelIds = all;
    }

    function clearAll(provider: CustomProvider) {
        provider.modelIds = [];
    }

    function addManual(provider: CustomProvider) {
        const value = (manual[provider.id] ?? '').trim();
        if (!value) return;
        if (!provider.modelIds.includes(value)) {
            provider.modelIds.push(value);
        }
        if (!(available[provider.id] ?? []).includes(value)) {
            available[provider.id] = [...(available[provider.id] ?? []), value];
        }
        manual[provider.id] = '';
    }
</script>

<div class="flex flex-col mt-4">
    <div class="flex items-center justify-between">
        <span class="text-textcolor text-lg">{language.customProviders}</span>
        <Button size="sm" styled="outlined" onclick={addProvider}>
            <span class="flex items-center gap-1"><PlusIcon size={16} /> {language.addProvider}</span>
        </Button>
    </div>
    <span class="text-textcolor2 text-sm">{language.customProvidersDesc}</span>

    {#each providers as provider, index (provider.id)}
        <div class="flex flex-col mt-2">
            <button
                class="hover:bg-selected px-6 py-2 text-lg rounded-t-md border-selected border flex justify-between items-center"
                class:bg-selected={opened === provider.id}
                class:rounded-b-md={opened !== provider.id}
                onclick={() => {
                    opened = opened === provider.id ? null : provider.id;
                }}
            >
                <span class="text-left truncate">
                    {provider.name || language.unnamed}
                    <span class="text-textcolor2 text-sm ml-2">{provider.modelIds?.length ?? 0} {language.providerModelCount}</span>
                </span>
                <span class="flex items-center gap-1">
                    {#if opened === provider.id}
                        <ChevronUp size={18} />
                    {:else}
                        <ChevronDown size={18} />
                    {/if}
                </span>
            </button>
            {#if opened === provider.id}
                <div class="flex flex-col border border-selected p-3 rounded-b-md gap-1">
                    <span class="text-textcolor mt-2">{language.providerName}</span>
                    <TextInput size="sm" bind:value={provider.name} placeholder="My Relay" />

                    <span class="text-textcolor mt-2">{language.providerType}</span>
                    <SelectInput
                        size="sm"
                        value={provider.type}
                        onchange={(e) => setProviderType(provider, e.currentTarget.value)}
                    >
                        <OptionInput value="openai">{language.providerTypeOpenAI}</OptionInput>
                        <OptionInput value="anthropic">{language.providerTypeAnthropic}</OptionInput>
                        <OptionInput value="gemini">{language.providerTypeGemini}</OptionInput>
                    </SelectInput>

                    <span class="text-textcolor mt-2">{language.providerBaseUrl}</span>
                    <TextInput size="sm" bind:value={provider.baseUrl} placeholder="https://api.example.com/v1" />
                    {#if provider.baseUrl}
                        <span class="text-textcolor2 text-xs break-all">{language.providerEndpoint}: {getProviderRequestUrl(provider)}</span>
                    {/if}

                    <span class="text-textcolor mt-2">{language.providerApiKey}</span>
                    <div class="flex items-center gap-2">
                        <TextInput size="sm" bind:value={provider.key} hideText={!showKey[provider.id]} placeholder="sk-..." />
                        <Button
                            size="sm"
                            styled="outlined"
                            onclick={() => {
                                showKey[provider.id] = !showKey[provider.id];
                            }}
                        >{showKey[provider.id] ? 'Hide' : 'Show'}</Button>
                    </div>

                    <span class="text-textcolor mt-2">{language.providerModels}</span>
                    <div class="flex flex-wrap items-center gap-2">
                        <Button
                            size="sm"
                            styled="outlined"
                            disabled={loading === provider.id}
                            onclick={() => fetchModels(provider)}
                        >
                            <span class="flex items-center gap-1">
                                <RefreshCwIcon size={14} />
                                {loading === provider.id ? language.providerFetching : language.providerFetchModels}
                            </span>
                        </Button>
                        <Button size="sm" styled="outlined" onclick={() => selectAll(provider)}>{language.providerSelectAll}</Button>
                        <Button size="sm" styled="outlined" onclick={() => clearAll(provider)}>{language.providerClear}</Button>
                    </div>
                    {#if errors[provider.id]}
                        <span class="text-draculared text-xs break-all whitespace-pre-line">{errors[provider.id]}</span>
                    {/if}
                    <div class="flex flex-col mt-2 max-h-72 overflow-y-auto border border-darkborderc rounded-md p-2">
                        {#each [...new Set([...(available[provider.id] ?? []), ...(provider.modelIds ?? [])])] as model (model)}
                            <CheckInput
                                name={model}
                                check={provider.modelIds.includes(model)}
                                onChange={(check) => toggleModel(provider, model, check)}
                            />
                        {:else}
                            <span class="text-textcolor2 text-sm">{language.providerNoModels}</span>
                        {/each}
                    </div>
                    <div class="flex items-center gap-2 mt-2">
                        <TextInput size="sm" bind:value={manual[provider.id]} placeholder="gpt-4o-mini" />
                        <Button size="sm" styled="outlined" onclick={() => addManual(provider)}>{language.providerAddModel}</Button>
                    </div>

                    <span class="text-textcolor mt-2">{language.providerExtraParams}</span>
                    <TextAreaInput
                        bind:value={provider.extraParams}
                        placeholder={`temperature=0.8\nheader::X-Custom=value`}
                    />

                    <div class="flex items-center justify-end gap-1 mt-3">
                        <Button size="sm" styled="outlined" onclick={() => moveProvider(index, -1)}><ArrowUp size={16} /></Button>
                        <Button size="sm" styled="outlined" onclick={() => moveProvider(index, 1)}><ArrowDown size={16} /></Button>
                        <Button size="sm" styled="danger" onclick={() => removeProvider(index)}>
                            <span class="flex items-center gap-1"><TrashIcon size={16} /> {language.providerDelete}</span>
                        </Button>
                    </div>
                </div>
            {/if}
        </div>
    {/each}
</div>
