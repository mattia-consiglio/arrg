#ifndef ARRG_COMUNE
#define ARRG_COMUNE
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

// Le materie: tutte in tre immagini a strati, uguali per ogni modello e per il terreno.
TEXTURE2D_ARRAY(_Tinte); SAMPLER(sampler_Tinte);
TEXTURE2D_ARRAY(_Normali); SAMPLER(sampler_Normali);
TEXTURE2D_ARRAY(_Orm); SAMPLER(sampler_Orm);
// Un rumore morbido che si ripete ogni 64 caselle.
TEXTURE2D(_Rumore); SAMPLER(sampler_Rumore);
// Cosa si è esplorato: r = mai visto (0) o visto (1), g = qualcuno sta guardando.
TEXTURE2D(_Nebbia); SAMPLER(sampler_Nebbia);
float4 _NebbiaArea; // angolo e uno diviso i lati, in coordinate del gioco
float _Ora;         // secondi di gioco, per tutto ciò che si muove
half _Buio;         // 0 di giorno, 1 di notte

float Rumore(float2 p) { return SAMPLE_TEXTURE2D(_Rumore, sampler_Rumore, p / 64).r; }
float RumoreV(float2 p) { return SAMPLE_TEXTURE2D_LOD(_Rumore, sampler_Rumore, p / 64, 0).r; }
/// Unity specchia la x: qui si torna alle coordinate del gioco.
float2 NelGioco(float3 ws) { return float2(-ws.x, ws.z); }

/// Quanta foschia c'è: 0 dove si vede bene, un velo sul mare già visto, 1 dove non è mai arrivato nessuno.
half Foschia(float2 p) {
    float2 uv = (p - _NebbiaArea.xy) * _NebbiaArea.zw;
    float fuori = length(max(abs(uv - .5) - .5, 0) / _NebbiaArea.zw) / 60;
    half2 c = SAMPLE_TEXTURE2D_LOD(_Nebbia, sampler_Nebbia, uv, 0).rg;
    return saturate(max(1 - c.r, (1 - c.g) * .36) + fuori);
}
// Di notte il chiaro di luna segna i contorni: navi, mostri e case si staccano dal mare scuro. `pieno` schiarisce anche il resto.
half3 Contorno(half3 n, half3 v, half3 tinta, half pieno) { half g = 1 - saturate(dot(n, v)); return _Buio * half3(.34, .46, .7) * (g * g * g * (.3 + tinta) + pieno * tinta); }
half3 ColoreNuvole() { return lerp(half3(.55, .66, .74), half3(.035, .055, .095), _Buio); }
/// Il mondo sbiadisce verso le nuvole.
half3 Vela(half3 c, float3 ws) { half f = Foschia(NelGioco(ws)); return lerp(c, ColoreNuvole(), f * f * .85); }

/// Il sole con la sua ombra. Oltre l'ombra calcolata si leggerebbe il bordo dell'immagine, e una torre lontana farebbe una striscia scura lunga chilometri: lì l'ombra sfuma via.
Light SoleVicino(float4 dove, float3 ws) { Light l = GetMainLight(dove); l.shadowAttenuation = lerp(l.shadowAttenuation, 1, GetMainLightShadowFade(ws)); return l; }

/// La luce su una superficie, con i riflessi. Sul telefono, con i dettagli alti, brilla solo il sole o la luna e non sui modelli lontani; le lampade danno luce diffusa.
half3 Illumina(InputData inputData, SurfaceData s) {
#if defined(SHADER_API_MOBILE)
    half3 nw = inputData.normalWS; half3 lu = inputData.bakedGI * s.occlusion;
    Light lm = SoleVicino(inputData.shadowCoord, inputData.positionWS); lu += lm.color * (saturate(dot(nw, lm.direction)) * lm.shadowAttenuation);
    half3 brilla = 0;
    #if defined(_LUCIDO) && !defined(_LONTANO)
    half ruvido = max(1 - s.smoothness, .09); ruvido *= ruvido; half ruvido2 = ruvido * ruvido;
    float3 mezzo = normalize(float3(lm.direction) + float3(inputData.viewDirectionWS)); float nh = saturate(dot(float3(nw), mezzo)); half lh = saturate(dot(lm.direction, half3(mezzo)));
    float giu = nh * nh * (ruvido2 - 1) + 1.00001;
    half quanto = ruvido2 / max(giu * giu * max(.1h, lh * lh) * (ruvido * 4 + 2), 1e-4);
    brilla = min(lerp(half3(.04, .04, .04), s.albedo, s.metallic) * quanto * lm.color * (saturate(dot(nw, lm.direction)) * lm.shadowAttenuation), 1.7);
    #endif
    #if defined(_ADDITIONAL_LIGHTS)
    uint quante = GetAdditionalLightsCount();
    LIGHT_LOOP_BEGIN(quante)
        Light l = GetAdditionalLight(lightIndex, inputData.positionWS, inputData.shadowMask); lu += l.color * (saturate(dot(nw, l.direction)) * l.distanceAttenuation * l.shadowAttenuation);
    LIGHT_LOOP_END
    #endif
    return s.albedo * lu + s.emission + brilla;
#else
    // Un vetro o un ottone che specchia il sole brilla, ma non deve accecare.
    return s.emission + min(UniversalFragmentPBR(inputData, s).rgb - s.emission, 1.7);
#endif
}
InputData Punto(float3 ws, float4 cs, half3 n) {
    InputData d = (InputData)0; d.positionWS = ws; d.positionCS = cs; d.normalWS = n; d.viewDirectionWS = GetWorldSpaceNormalizeViewDir(ws);
    d.shadowCoord = TransformWorldToShadowCoord(ws); d.normalizedScreenSpaceUV = GetNormalizedScreenSpaceUV(cs); d.bakedGI = SampleSH(n); d.shadowMask = 1; return d;
}
float3 _LightDirection, _LightPosition;
float4 PostoOmbra(float3 ws, float3 n) {
#if _CASTING_PUNCTUAL_LIGHT_SHADOW
    float3 l = normalize(_LightPosition - ws);
#else
    float3 l = _LightDirection;
#endif
    float4 cs = ApplyShadowClamping(TransformWorldToHClip(ApplyShadowBias(ws, n, l)));
#if _CASTING_PUNCTUAL_LIGHT_SHADOW // le sbarre di una lanterna stanno più vicine del piano minimo di Unity: si schiacciano lì. Solo le lanterne hanno scostamento zero
    if (_ShadowBias.y == 0) {
    #if UNITY_REVERSED_Z
        cs.z = min(cs.z, cs.w * .9999);
    #else
        cs.z = max(cs.z, -cs.w * .9999);
    #endif
    }
#endif
    return cs;
}
#endif
