#ifndef ARRG_GOCCE
#define ARRG_GOCCE
#include "Comune.hlsl"
half4 _LuceCielo;
/// La luce che prende un granello di fumo o d'acqua, calcolata una volta per tutto il quadrato.
half3 LuceQui(float3 ws, float4 cs) {
    Light s = GetMainLight(); half3 l = _LuceCielo.rgb + s.color * .4;
#if defined(_ADDITIONAL_LIGHTS)
    half3 vive = 0; InputData inputData = (InputData)0; inputData.positionWS = ws; float4 sp = ComputeScreenPos(cs); inputData.normalizedScreenSpaceUV = saturate(sp.xy / sp.w); uint quante = GetAdditionalLightsCount();
    LIGHT_LOOP_BEGIN(quante)
        Light a = GetAdditionalLight(lightIndex, ws, half4(1, 1, 1, 1)); vive += a.color * (a.distanceAttenuation * .5);
    LIGHT_LOOP_END
    l += vive / (1 + max(vive.r, max(vive.g, vive.b))); // un lampo vicinissimo rischiara il fumo, non lo rende una lampada
#endif
    return l;
}
#endif
