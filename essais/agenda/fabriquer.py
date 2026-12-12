# Fabrique trois images d'agenda FICTIVES (noms inventés) pour essayer la lecture d'image.
# Aucune ne reproduit un logiciel réel : ce sont trois styles courants (liste, grille colorée, deux fauteuils en petit).
import json
from PIL import Image, ImageDraw, ImageFont
D="/System/Library/Fonts/Supplemental/"
def f(n,s): return ImageFont.truetype(D+n,s)
RDV=[("08:30","DURAND","Élise","Contrôle + détartrage",30),
("09:00","MARTINEAU","Paul","Pose implant 36",60),
("10:00","LE GOFF","Maëlle","Empreinte couronne 14",30),
("10:30","BEN SAÏD","Karim","Urgence douleur",20),
("11:00","D'ANGELO","Rosa","Dépose sutures",15),
("11:30","DE LA TOUR","Anne-Sophie","Devis prothèse",30),
("14:00","PETITJEAN","Hugo","Extraction 48",45),
("15:00","NGUYEN","Thi Lan","Composite 26",30),
("15:30","LEFÈVRE","Noël","Greffe osseuse secteur 2",90),
("17:00","OUEDRAOGO","Aïcha","Consultation implantaire",30)]
json.dump([dict(heure=h,nom=n,prenom=p,motif=m) for h,n,p,m,_ in RDV],open("verite.json","w"),ensure_ascii=False,indent=1)

# 1. Liste du jour, fond clair, une ligne par rendez-vous
im=Image.new("RGB",(1280,640),"#f4f6f8"); d=ImageDraw.Draw(im)
d.rectangle([0,0,1280,44],fill="#2b579a"); d.text((16,12),"Agenda — Dr EXEMPLE — lundi 14 décembre 2026",font=f("Tahoma Bold.ttf",17),fill="white")
d.rectangle([0,44,1280,74],fill="#dfe5ec")
for x,t in ((16,"Heure"),(110,"Patient"),(470,"Motif"),(900,"Durée"),(1010,"Fauteuil")): d.text((x,51),t,font=f("Tahoma Bold.ttf",13),fill="#333")
y=74
for i,(h,n,p,m,du) in enumerate(RDV):
    d.rectangle([0,y,1280,y+44],fill="#ffffff" if i%2==0 else "#eef2f6"); d.line([0,y+44,1280,y+44],fill="#d0d6dd")
    d.text((16,y+13),h,font=f("Tahoma.ttf",15),fill="#111"); d.text((110,y+13),n+" "+p,font=f("Tahoma.ttf",15),fill="#111")
    d.text((470,y+13),m,font=f("Tahoma.ttf",15),fill="#333"); d.text((900,y+13),str(du)+" min",font=f("Tahoma.ttf",15),fill="#333"); d.text((1010,y+13),"1",font=f("Tahoma.ttf",15),fill="#333")
    y+=44
im.save("agenda-1-liste.png")

# 2. Grille horaire, blocs de couleur, texte petit (12 px), heures « 8h30 » à gauche
COUL=["#1f6fb5","#f2c94c","#6fcf97","#eb5757","#bb6bd9","#f2994a","#56ccf2","#27ae60","#2d3e8f","#e0e0e0"]
im=Image.new("RGB",(1100,900),"white"); d=ImageDraw.Draw(im)
d.rectangle([0,0,1100,36],fill="#e9e9e9"); d.text((70,10),"Lundi 14/12/2026 — Fauteuil 1",font=f("Arial Bold.ttf",14),fill="#222")
def yy(h): hh,mm=h.split(":"); return 36+int(((int(hh)-8)*60+int(mm))*1.5)
for t in range(8*60,18*60,30):
    y=36+int((t-480)*1.5); d.line([0,y,1100,y],fill="#d8d8d8" if t%60 else "#aaaaaa")
    d.text((8,y+3),"%dh%02d"%(t//60,t%60),font=f("Arial.ttf",12),fill="#555")
d.line([60,36,60,900],fill="#aaaaaa")
for i,(h,n,p,m,du) in enumerate(RDV):
    y=yy(h); c=COUL[i%len(COUL)]; clair=c in("#f2c94c","#6fcf97","#56ccf2","#e0e0e0","#f2994a")
    d.rectangle([62,y+1,1090,y+int(du*1.5)-1],fill=c,outline="#555")
    d.text((68,y+4),"%s %s — %s"%(n,p,m),font=f("Arial Bold.ttf" if i%2 else "Arial.ttf",12),fill="#111" if clair else "white")
im.save("agenda-2-grille.png")

# 3. Deux fauteuils côte à côte, texte très petit (10 px), heure dans le bloc, image compressée (JPEG)
im=Image.new("RGB",(900,700),"#fbfbfb"); d=ImageDraw.Draw(im)
d.rectangle([0,0,900,28],fill="#3c3c3c"); d.text((60,7),"Fauteuil 1",font=f("Verdana Bold.ttf",11),fill="white"); d.text((480,7),"Fauteuil 2",font=f("Verdana Bold.ttf",11),fill="white")
for t in range(8*60,18*60,30):
    y=28+int((t-480)*1.1); d.line([0,y,900,y],fill="#dddddd"); d.text((6,y+2),"%02d:%02d"%(t//60,t%60),font=f("Verdana.ttf",9),fill="#777")
for i,(h,n,p,m,du) in enumerate(RDV):
    hh,mm=h.split(":"); y=28+int(((int(hh)-8)*60+int(mm))*1.1); x=52 if i%2==0 else 472; c=COUL[(i*3)%len(COUL)]; clair=c in("#f2c94c","#6fcf97","#56ccf2","#e0e0e0","#f2994a")
    d.rectangle([x,y+1,x+410,y+max(int(du*1.1),15)-1],fill=c,outline="#666")
    d.text((x+4,y+2),"%s %s %s - %s"%(h,n,p,m),font=f("Verdana.ttf",10),fill="#111" if clair else "white")
im.save("agenda-3-deux-fauteuils.jpg",quality=60)
