"""Builds src/core/data.json (icon and letter templates) and src/ui/alagard.ttf from your own Megabonk install.
Only needed again if a game update changes the icons. Needs: UnityPy, Pillow.
Usage: python build-data.py [path to Megabonk_Data]"""
import sys, os, struct, json, base64, io
import UnityPy
from PIL import Image, ImageFont, ImageDraw
G = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser('~/.local/share/Steam/steamapps/common/Megabonk/Megabonk_Data')
WEAPONS = {'Aegis':'Aegis','Aura':'Aura','Axe':'Axe','Bananarang':'Bananarang','BlackHole':'Black Hole','BloodMagic':'Blood Magic','Bluetooth Knife':'Wireless Dagger','Bone':'Bone','Bow':'Bow','Chunkers':'Chunkers','CorruptedSword':'Corrupted Sword','Dexecutioner':'Dexecutioner','Dice':'Dice','DragonsBreath':"Dragon's Breath",'Firestaff':'Firestaff','Firewalker':'Flamewalker','Frostwalker':'Frostwalker','HeroSword':'Hero Sword','Katana':'Katana','LightningStaff':'Lightning Staff','Mine':'Mines','Poison Flask':'Poison Flask','Revolver':'Revolver','Scythe':'Scythe','Shotgun':'Shotgun','SluttyRocket':'Slutty Rocket','Sniper':'Sniper Rifle','Space Noodle':'Space Noodle','Sword':'Sword','Tornado':'Tornado'}
TOMES = {'ArmorTome':'Armor Tome','AttractionTome':'Attraction Tome','BloodTOme':'Bloody Tome','ChaosTome':'Chaos Tome','CooldownTome':'Cooldown Tome','CursedTome':'Cursed Tome','DamageTome':'Damage Tome','DurationTome':'Duration Tome','EvasionTome':'Evasion Tome','GoldenTome':'Golden Tome','HealthTome':'Health Tome','KnockbackTome':'Knockback Tome','LuckTome':'Luck Tome','PrecisionTome':'Precision Tome','ProjectileSpeedTOme':'Projectile Speed Tome','QuantityTome':'Quantity Tome','RegenerationTome':'Regen Tome','Retaliation':'Thorns Tome','ShieldTome':'Shield Tome','SilverTome':'Silver Tome','SizeTome':'Size Tome','SpeedTome':'Agility Tome','XpTome':'XP Tome'}
ITEMS = {'Bloody Cleaver':'Bloody Cleaver','Chonkplate':'Chonkplate','GamerLens':'Gamer Goggles','Gasmask':'Gas Mask','GrandmasSecretTonic':"Grandma's Secret Tonic",'IdleJuice':'Idle Juice','ItemAnvil':'Anvil','ItemBackpack':'Backpack','ItemBattery':'Battery','ItemBeefyRing':'Beefy Ring','ItemBeer':'Beer','ItemBobDead':'Bob (Dead)','ItemBobsLantern':"Bob's Light",'ItemBonker':'Big Bonk','ItemBorgor':'Borgar','ItemBossBuster':'Boss Buster','ItemBrassKnuckle':'Brass Knuckles','ItemCactus':'Cactus','ItemCampfire':'Campfire','ItemCreditCardGreen':'Credit Card (Green)','ItemCreditCardRed':'Credit Card (Red)','ItemCursedDoll':'Cursed Doll','ItemDemonBlade':'Demonic Blade','ItemDemonBlood':'Demonic Blood','ItemDemonSoul':'Demonic Soul','ItemDragonfire':'Dragonfire','ItemEagleClaw':'Eagle Claw','ItemEchoShard':'Echo Shard','ItemElectricPlug':'Electric Plug','ItemEnergyCore':'Energy Core','ItemFeathers':'Feathers','ItemFork':'Giant Fork','ItemGhost':'Ghost','ItemGlovesBloody':'Slurp Gloves','ItemGlovesCursed':'Cursed Grabbies','ItemGlovesLightning':'Thunder Mitts','ItemGlovesPoison':'Moldy Gloves','ItemGlovesPower':'Power Gloves','ItemGoldenGlove':'Golden Glove','ItemGoldenRing':'Golden Ring','ItemGoldenShield':'Golden Shield','ItemGoldenSneakers':'Golden Sneakers','ItemGymSauce':'Gym Sauce','ItemHolyBook':'Holy Book','ItemIceCrystal':'Ice Crystal','ItemIceCube':'Ice Cube','ItemKey':'Key','ItemLeechingCrystal':'Leeching Crystal','ItemLightningOrb':'Lightning Orb','ItemMedkit':'Medkit','ItemMirror':'Mirror','ItemMoldyCheese':'Moldy Cheese','ItemOats':'Oats','ItemOldMask':'Old Mask','ItemOverpoweredLamp':'Overpowered Lamp','ItemPhantomShroud':'Phantom Shroud','ItemPot':'Pot (Stainless Steel)','ItemPumpkin':'Pumpkin','ItemQuinsMask':"Quin's Mask",'ItemRollerblades':'Turbo Skates','ItemScarf':'Scarf','ItemShadowJuice':'Forbidden Juice','ItemShatteredWisdom':'Shattered Knowledge','ItemSkuleg':'Skuleg','ItemSlipperyRing':'Slippery Ring','ItemSluttyCannon':'Slutty Cannon','ItemSnek':'Snek','ItemSoulHarvester':'Soul Harvester','ItemSpeedyCloak':"Coward's Cloak",'ItemSpicyMeatball':'Spicy Meatball','ItemSpikyShieldf':'Spiky Shield','ItemSuckyHoof':'Sucky Magnet','ItemTacticalGoggles':'Tactical Glasses','ItemTimeBracelet':'Time Bracelet','ItemTurboSocks':'Turbo Socks','ItemWizardsHat':"Wizard's Hat",'ItemWrench':'Wrench','ItemZaWarudo':'Za Warudo','Itembeacon':'Beacon','JoesDagger':"Joe's Dagger",'Kevin':'Kevin','Speed boi':'Speed Boi','ToxicBarrel':'Toxic Barrel','Unstable Transfusion':'Unstable Transfusion','itemClover':'Clover'}
KIND = {**{k: ('w', v) for k, v in WEAPONS.items()}, **{k: ('t', v) for k, v in TOMES.items()}, **{k: ('i', v) for k, v in ITEMS.items()}}
KIND['Lock'] = ('x', 'Lock')
icons, fonts, pixter, atlas = {}, {}, None, None
def b64(b): return base64.b64encode(bytes(b)).decode()
def glyph(im, base, cap):
    """bbox of ink -> [x0, top above baseline, width, height] in cap heights + 16x16 coverage"""
    bb = im.getbbox()
    if not bb: return None
    c = im.crop(bb).resize((16, 16), Image.BOX)
    return [round((base - bb[1]) / cap, 3), round((bb[2] - bb[0]) / cap, 3), round((bb[3] - bb[1]) / cap, 3), b64(c.tobytes())]
for f in ('sharedassets0.assets', 'sharedassets1.assets', 'sharedassets2.assets'):
    for o in UnityPy.load(os.path.join(G, f)).objects:
        if o.type.name == 'Texture2D':
            t = o.read()
            if t.m_Name in KIND and t.m_Width == 32 and t.m_Name not in icons: icons[t.m_Name] = b64(t.image.convert('RGBA').tobytes())
            if t.m_Name == 'Pixter Granular Bold SDF Atlas': atlas = t.image.convert('RGBA').split()[3]
        elif o.type.name == 'Font' and f == 'sharedassets0.assets':
            t = o.read()
            if t.m_Name == 'alagard':
                raw = bytes(x & 255 for x in t.m_FontData); open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'ui', 'alagard.ttf'), 'wb').write(raw); ft = ImageFont.truetype(io.BytesIO(raw), 64); out = {}
                def draw(c):
                    im = Image.new('L', (120, 120), 0); ImageDraw.Draw(im).text((20, 90), c, 255, font=ft, anchor='ls'); return im
                bb = draw('E').getbbox(); cap = 90 - bb[1]
                for c in 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789%.:+-,\'()&?!': out[c] = glyph(draw(c), 90, cap)
                fonts['alagard'] = out
        elif o.type.name == 'MonoBehaviour' and f == 'sharedassets1.assets':
            r = o.get_raw_data()
            if b'Pixter Granular Bold SDF' in r[:200]: pixter = r
d, ch, best = pixter, {}, (0, 0)
for off in range(0, len(d) - 64, 4):
    n = 0
    while off + 16 * n + 16 <= len(d):
        a, u, g, s = struct.unpack('<IIIf', d[off + 16 * n:off + 16 * n + 16])
        if a != 1 or not 32 <= u < 0x3000 or s != 1.0: break
        n += 1
    if n > best[1]: best = (off, n)
for i in range(best[1]):
    a, u, g, s = struct.unpack('<IIIf', d[best[0] + 16 * i:best[0] + 16 * i + 16]); ch[g] = chr(u)
start = next(o for o in range(0, best[0], 4) if all(struct.unpack('<I', d[o + 52 * k:o + 52 * k + 4])[0] in ch and struct.unpack('<f', d[o + 52 * k + 40:o + 52 * k + 44])[0] == 1.0 for k in range(20)))
gl = {}
for k in range(best[1]):
    v = struct.unpack('<I5f4if', d[start + 52 * k:start + 52 * k + 44]); gl[ch[v[0]]] = v
cap = gl['E'][4]; out = {}
for c, v in gl.items():
    x, y, w, h = v[6:10]
    if c.isalnum() or c in '%.+-':
        im = atlas.crop((x, 512 - y - h, x + w, 512 - y)).point(lambda p: 255 if p > 127 else 0)
        bb = im.getbbox()
        if bb: out[c] = [round((v[4] - bb[1]) / cap, 3), round((bb[2] - bb[0]) / cap, 3), round((bb[3] - bb[1]) / cap, 3), b64(im.crop(bb).resize((16, 16), Image.BOX).tobytes())]
fonts['pixter'] = out
missing = [k for k in KIND if k not in icons]
if missing: print('missing icons:', missing)
here = os.path.dirname(os.path.abspath(__file__))
json.dump({'icons': [[*KIND[k], v] for k, v in icons.items()], 'fonts': fonts}, open(os.path.join(here, '..', 'src', 'core', 'data.json'), 'w'))
print(len(icons), 'icons,', {k: len(v) for k, v in fonts.items()})
