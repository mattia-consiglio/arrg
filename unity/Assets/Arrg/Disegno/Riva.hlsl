#ifndef ARRG_RIVA
#define ARRG_RIVA
#include "Comune.hlsl"
// Il passo delle onde sulla costa. Lo leggono il mare, la sabbia e gli spruzzi: così l'onda che si vede arrivare è la stessa che sale sulla spiaggia e sbatte sugli scogli.
// Un giro intero è un'onda, circa sette secondi: a riva arriva quando il giro passa da un numero intero al successivo.
#define GIRI_AL_SECONDO .15
// Nel mare ricco l'onda arriva quasi di fronte: sfasamenti più dolci lungo la costa, così sale dal mare e non si chiude di lato.
float GiroRicco(float2 p) { return _Ora * .15 + Rumore(p * .021) * 1.1 + Rumore(p * .09) * .16; }
#if defined(_MARE_RICCO)
float Giro(float2 p) { return GiroRicco(p); }
#else
float Giro(float2 p) { return _Ora * .15 + Rumore(p * .021) * 3 + Rumore(p * .09) * .4; }
#endif
float _MareMedio; // 1 quando gli spruzzi accompagnano il mare semplice, che ha un passo suo lungo la costa
float GiroV(float2 p) { return _Ora * .15 + RumoreV(p * .021) * lerp(1.1, 3, _MareMedio) + RumoreV(p * .09) * lerp(.16, .4, _MareMedio); }
/// Quanto è grossa l'onda numero n in quel punto, da 0 a 1.
float Grossa(float2 p, float n) { return smoothstep(.25, .65, RumoreV(p * .055 + n * 5.3)); }
/// Fin dove si stende sulla sabbia, in metri.
float Arriva(float2 p, float n) { return .7 + 2.9 * Grossa(p, n - 1); }
/// Quanta della sua strada ha fatto l'acqua: sale svelta, si ferma e torna indietro piano. f: da 0 a 1 tra un'onda e l'altra.
#define SALE .2
#define TORNA .72
float Stesa(float f) { float su = 1 - f / SALE, giu = (f - SALE) / TORNA; return f < SALE ? 1 - su * su : max(0, 1 - giu * giu); }
/// A che punto del giro l'acqua lascia la sabbia che sta a questa parte della strada.
float Lascia(float parte) { return SALE + TORNA * sqrt(saturate(1 - parte)); }

/// La schiuma sull'acqua che si stende, e il colore di quell'acqua proprio sul filo della riva.
// Il bianco arriva con il frangente un attimo prima del giro nuovo, si stende e si dirada: mai uno stacco.
float Coperta(float f) { return max(max(0, .82 - f * .95), .82 * smoothstep(.86, 1, f)); }
#define ACQUA_BASSA half3(.4, .62, .52)

/// La roccia che l'onda ha colpito: resta scura, cola a rivoli e si riasciuga dall'alto prima della prossima. x: quanto è bagnata, y: quanto luccica.
half2 Schiaffo(float3 ws, float lungo) {
    float2 p = float2(-ws.x, ws.z); float giro = GiroRicco(p) + .07, f = frac(giro), bagna = .6 + 1.7 * Grossa(p, floor(giro) - 1) + (Rumore(p * 1.1) - .5) * .9, cola = Rumore(float2(lungo * 2.6, ws.y * .3)) - .5;
    float resta = lerp(.35, lerp(bagna, .35, smoothstep(.1, .97, f)), smoothstep(0, .05, f)) /* l'acqua sale in un attimo, ma sale: senza, tra una roccia già colpita e quella accanto resterebbe un taglio */ + cola * 1.3 * smoothstep(0, .25, f); half scura = smoothstep(.3, -.3, ws.y - resta);
    return half2(scura, scura * (1 - smoothstep(.1, .9, f) * .7));
}

TEXTURE2D(_Bolle); SAMPLER(sampler_Bolle);
/// Schiuma con uno spessore: bolle larghe, fitte e minute, più bianche dove è alta e in ombra dal lato opposto al sole. quanta: 0 niente, 1 piena.
half4 Bianco(float2 p, half quanta) {
    float2 lento = float2(_Ora * .012, -_Ora * .009); half3 a = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, p / 10 + lento).rgb;
    float2 q = p.yx / 5.3 + lento.yx * 1.4 + (a.b - .5) * .05; half3 b = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, q).rgb, c = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, p / 2.3 - lento * 2 + (a.b - .5) * .1).rgb;
    half oltre = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, q + float2(.022, .01)).g;
    half rete = a.r * .36 + b.g * .26 + a.b * .2 + c.g * .18, da = 1.02 - clamp(quanta, 0, 1.3) * .88, alta = smoothstep(da, da + .45, rete);
    return half4(lerp(half3(.5, .72, .74), half3(.88, .95, .94), alta) * (1 + (b.g - oltre) * .35), smoothstep(da, da + .2, rete) * step(.001, quanta));
}
#endif
