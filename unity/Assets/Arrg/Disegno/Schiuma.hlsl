#ifndef ARRG_SCHIUMA
#define ARRG_SCHIUMA
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
#include "Riva.hlsl"
// Tutto qui è nelle coordinate del gioco: solo alla fine si torna in quelle di Unity.
float4 SulMare(float2 p, float y) { return TransformWorldToHClip(float3(-p.x, y, p.y)); }
float3 NelMondo(float2 p) { return float3(-p.x, .05, p.y); }
/// Quanta schiuma: 0 niente, 1 bianco pieno. In mezzo la rete si apre e si consuma.
half Pizzo(float2 p, half quanta) {
    half3 a = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, p / 11 + float2(_Ora * .012, -_Ora * .009)).rgb, b = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, p.yx / 6.7 + float2(-_Ora * .017, _Ora * .013)).rgb;
    half rete = a.r * .46 + b.g * .3 + a.b * .24, da = 1.02 - clamp(quanta, 0, 1.3) * .88; return smoothstep(da, da + .16, rete) * step(.001, quanta);
}
/// Pendenza sul mare di un'altezza calcolata punto per punto.
float2 Pendenza(float alto, float2 p) {
    float2 dx = ddx(p), dy = ddy(p); float area = dx.x * dy.y - dx.y * dy.x; float2 d = float2(ddx(alto), ddy(alto));
    return float2(d.x * dy.y - d.y * dx.y, d.y * dx.x - d.x * dy.x) / (abs(area) < 1e-9 ? 1e-9 : area);
}
/// Il versante verso il sole specchia il cielo, l'altro si fa scuro.
half4 Versante(float2 pende) { half l = -dot(pende, float2(.42, .9)), su = clamp(l * 1.5, 0, .85), giu = clamp(-l * 1.3, 0, .7); return su > giu ? half4(.2, .4, .46, su) : half4(.004, .045, .11, giu); }
half4 Sopra(half4 sotto, half4 cima) { half a = cima.a + sotto.a * (1 - cima.a); return half4((cima.rgb * cima.a + sotto.rgb * sotto.a * (1 - cima.a)) / max(a, .0001), a); }
/// Acqua e schiuma di notte sono scure, tranne vicino a una luce.
half3 Rischiara(half3 c, float2 p, float4 cs) {
    float3 ws = NelMondo(p); Light s = SoleVicino(TransformWorldToShadowCoord(ws), ws); half ombra = s.shadowAttenuation;
#if defined(_MARE_RICCO)
    ombra = lerp(.3, 1, ombra); // la schiuma è piena d'aria: la luce ci passa dentro anche dove cade l'ombra della nave
#endif
    half3 l = SampleSH(half3(0, 1, 0)) + s.color * (s.direction.y * ombra);
#if defined(_ADDITIONAL_LIGHTS)
    InputData inputData = (InputData)0; inputData.positionWS = ws; inputData.normalizedScreenSpaceUV = GetNormalizedScreenSpaceUV(cs); uint quante = GetAdditionalLightsCount();
    LIGHT_LOOP_BEGIN(quante)
        Light a = GetAdditionalLight(lightIndex, ws, half4(1, 1, 1, 1)); l += a.color * (saturate(a.direction.y) * a.distanceAttenuation);
    LIGHT_LOOP_END
#endif
    return Vela(c * l, ws);
}
#endif
