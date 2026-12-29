# tutte le persone: base (u uomo, d donna), gesto, vestiti e colori
A_=(0xb07a55,0xc68e68,0x98603f); B_=(0x8a5a3c,0xa06c48,0x6e4229); C_=(0x5e3c28,0x744c33,0x452a1a); D_=(0xbe8a66,0xd29c78,0xa46a4a) # incarnati
NERI=(.012,.008,.006,1); CASTANI=(.05,.026,.013,1); GRIGI=(.22,.20,.18,1); ROSSI=(.13,.045,.016,1)
CRUDA=(0xd8ccb0,0xccbd9c,0xb09f7c); BIANCA=(0xe2dbc8,0xd8ceb6,0xbcae90); AZZURRA=(0x8fa0a8,0x9aabb2,0x6c7e88); OCRA=(0xc2a264,0xcdb07a,0x9a7c46); RUGGINE=(0xa4603e,0xb06e4a,0x7c4429)
GRIGIO=(0x55606b,0x616c76,0x3f4852); MARRONE=(0x6a543e,0x786048,0x4c3b2a); TELA=(0x9a8d72,0xa89b80,0x786c54); BLU=(0x38485e,0x43546c,0x28344a); VERDE=(0x4c5642,0x58634c,0x363e2e)
CHI={
 'minatore':dict(base='u',gesto='piccone',gilet=0,cappello='fazzoletto',tinta=(0x7c6440,0x8a7250,0x5a482c),barba='folta',camicia=CRUDA,panno=MARRONE,pelle=A_,capelli=CASTANI),
 'boscaiolo':dict(base='u',gesto='ascia',gilet=0,cappello='berretto',lana=(0x3c4a3e,0x47574a,0x2a352c),camicia=CRUDA,panno=MARRONE,barba='folta',capelli=ROSSI,pelle=D_),
 'fabbro':dict(base='u',gesto='martello',gilet=0,grembiule=1,cappello='fazzoletto',tinta=(0x8a3a2c,0x984836,0x64281e),panno=GRIGIO,pelle=B_,capelli=NERI),
 'fonditore':dict(base='u',gesto='mestolo',gilet=0,grembiule=1,cappello='berretto',camicia=AZZURRA,panno=MARRONE,barba='folta',capelli=GRIGI,pelle=A_),
 'mietitore':dict(base='u',gesto='falce',gilet=0,cappello='paglia',camicia=BIANCA,panno=TELA,pelle=D_,capelli=CASTANI),
 'pescatore':dict(base='u',gesto='canna',gilet=0,cappello='paglia',camicia=AZZURRA,panno=TELA,barba='folta',capelli=GRIGI,pelle=B_),
 'facchino':dict(base='u',gesto='solleva',gilet=0,cappello='fazzoletto',tinta=(0x3c5a78,0x486888,0x2a4058),camicia=OCRA,panno=BLU,pelle=C_,capelli=NERI,barba='rasata'),
 'chiacchierone':dict(base='u',gesto='parla',cappello='tricorno',lana=(0x3d3f52,0x494b60,0x2b2d3c),camicia=BIANCA,panno=MARRONE,pelle=D_,capelli=CASTANI,barba='rasata'),
 'attesa':dict(base='u',gesto='aspetta',cappello='feltro',lana=RUGGINE,panno=TELA,pelle=B_,capelli=NERI),
 'lanternaio':dict(base='u',gesto='porta_lanterna',cappello='tricorno',lana=(0x4a3a2a,0x584634,0x34281c),panno=BLU,pelle=A_,capelli=CASTANI),
 'sacco':dict(base='u',gesto='porta_sacco',china=9,gilet=0,cappello='fazzoletto',tinta=(0xb08a48,0xbc9858,0x846430),camicia=RUGGINE,panno=TELA,pelle=C_,capelli=NERI,barba='rasata'),
 'cassa':dict(base='u',gesto='porta_cassa',china=-2,cappello='berretto',tinta=(0x7a3028,0x8a3c32),lana=(0x5a5444,0x686250,0x423d30),panno=BLU,pelle=D_,capelli=ROSSI),
 'giogo':dict(base='u',gesto='giogo',china=5,gilet=0,cappello='paglia',camicia=AZZURRA,panno=MARRONE,pelle=B_,capelli=NERI),
 'carriola':dict(base='u',gesto='carriola',china=8,gilet=0,cappello='berretto',camicia=CRUDA,panno=VERDE,barba='folta',pelle=A_,capelli=CASTANI),
 'tagliacanna':dict(base='u',gesto='roncola',gilet=0,cappello='paglia',camicia=CRUDA,panno=BLU,pelle=C_,capelli=NERI),
 'segatore':dict(base='u',gesto='sega',gilet=0,cappello='berretto',lana=(0x6b4a32,0x7a563b,0x4e3524),camicia=BIANCA,panno=GRIGIO,pelle=A_,capelli=CASTANI),
 'carrellante':dict(base='u',gesto='spinge',china=12,gilet=0,cappello='fazzoletto',tinta=(0x6a5a44,0x786850,0x4c4030),camicia=OCRA,panno=GRIGIO,barba='folta',pelle=B_,capelli=NERI),
 'capitano':dict(base='u',gesto='guardia',cappello='tricorno',lana=(0x7e1f22,0x8c2a2a,0x5a1416),fascia=(0xb8923a,0xc6a24a,0x8a6a26),camicia=BIANCA,panno=(0x24262c,0x2e3038,0x181a1e),barba='folta',pelle=A_,capelli=NERI),
 'pirata':dict(base='u',gesto='guardia',gilet=0,cappello='fazzoletto',tinta=(0x8a2a24,0x98362e,0x641c18),fascia=(0x3a5a4a,0x466a56,0x284034),camicia=BIANCA,panno=TELA,pelle=D_,capelli=CASTANI),
 'bambino':dict(base='u',gesto='corre',eta=8,gilet=0,cappello='berretto',tinta=(0x3f5a4a,0x4b6856,0x2c4034),camicia=CRUDA,panno=RUGGINE,pelle=D_,capelli=CASTANI),
 'donna':dict(base='d',corpetto=(0x7a4030,0x884c3a,0x583024),gesto='passeggia',camicia=BIANCA,gonna=(0x3f5238,0x4b6042,0x2d3c28),balze=((.05,.062,0xc8b88a),),fascia=(0xe0d8c4,0xd2c8b0,0xb0a488),tinta=(0xc8983c,0xd4a64a,0x9c742a),quadri=(.03,0x7a2f24),pelle=A_,capelli=CASTANI),
 'spazzina':dict(base='d',corpetto=(0x4a4438,0x585044,0x342f26),gesto='spazza',grembiule=1,camicia=CRUDA,gonna=(0x6a4a6a,0x785878,0x4c344c),balze=None,fascia=(0xe0d8c4,0xd2c8b0,0xb0a488),tinta=(0xe6dfce,0xdcd2bc,0xb8ac90),pelle=D_,capelli=ROSSI),
 'annaffiatrice':dict(base='d',corpetto=(0x6a5a3a,0x786848,0x4c4028),gesto='annaffia',camicia=BIANCA,gonna=(0x35506e,0x40607f,0x26394f),balze=((.045,.06,0xe0d4b4),(.072,.08,0xe0d4b4)),fascia=(0x9a3a2e,0xa8463a,0x74281f),tinta=(0x35506e,0x40607f,0x26394f),quadri=(.026,0xe6e0d0),pelle=B_,capelli=NERI),
 'raccoglitrice':dict(base='d',corpetto=(0x44543c,0x506248,0x30402c),gesto='raccoglie',camicia=CRUDA,gonna=(0x7a5638,0x886244,0x583c26),balze=None,fascia=(0x5a6a4a,0x687a56,0x424e36),tinta=(0xe2dccc,0xd4cab4,0xb0a488),quadri=(.03,0x3c5a7a),pelle=C_,capelli=NERI),
 'comare':dict(base='d',corpetto=(0x3a4a5e,0x46586e,0x2a3644),gesto='parla',grembiule=1,camicia=BIANCA,gonna=(0x8a3a2c,0x984836,0x64281e),balze=None,fascia=(0xe0d8c4,0xd2c8b0,0xb0a488),tinta=(0x4c5a72,0x586884,0x384458),pelle=A_,capelli=GRIGI),
}
import os
def chi(): return CHI.get(os.environ.get('GENTE',''),{})
