"use client";
import {useEffect,useState,FormEvent,ChangeEvent} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {supabase} from "@/lib/supabase";
import {Store,ArrowLeft,LogOut,Plus,Trash2,Package,LoaderCircle} from "lucide-react";
type Product={id:string;title:string;description:string|null;category:string;price_mga:number;image_url:string|null;is_active:boolean};
const fmt=(n:number)=>new Intl.NumberFormat("fr-FR").format(n)+" Ar";
const BUCKET="product-images";

async function compressImage(file:File):Promise<Blob>{
 const bmp=await createImageBitmap(file);
 const max=1200;
 const scale=Math.min(1,max/Math.max(bmp.width,bmp.height));
 const w=Math.round(bmp.width*scale);
 const h=Math.round(bmp.height*scale);
 const canvas=document.createElement("canvas");
 canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext("2d");
 if(!ctx)throw new Error("Image illisible.");
 ctx.drawImage(bmp,0,0,w,h);
 return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Photo impossible à préparer.")),"image/jpeg",0.82));
}

export default function SellerPage(){
 const router=useRouter();
 const [session,setSession]=useState<any>(null);
 const [profile,setProfile]=useState<any>(null);
 const [products,setProducts]=useState<Product[]>([]);
 const [mode,setMode]=useState<"login"|"signup">("signup");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [shop,setShop]=useState("");
 const [city,setCity]=useState("");
 const [phone,setPhone]=useState("");
 const [title,setTitle]=useState("");
 const [category,setCategory]=useState("Mode");
 const [price,setPrice]=useState("");
 const [description,setDescription]=useState("");
 const [imageFile,setImageFile]=useState<File|null>(null);
 const [preview,setPreview]=useState("");
 const [fileKey,setFileKey]=useState(0);

 useEffect(()=>{if(!supabase)return;supabase.auth.getSession().then(({data})=>setSession(data.session));const {data}=supabase.auth.onAuthStateChange((_e,s)=>setSession(s));return()=>data.subscription.unsubscribe()},[]);

 useEffect(()=>{if(!session||!supabase)return;let alive=true;(async()=>{
  const {data:p}=await supabase.from("seller_profiles").select("*").eq("id",session.user.id).maybeSingle();
  if(alive){setProfile(p);if(p){setShop(p.shop_name||"");setCity(p.city||"");setPhone(p.whatsapp||p.phone||"")}}
  const {data}=await supabase.from("products").select("id,title,description,category,price_mga,image_url,is_active").eq("seller_id",session.user.id).order("created_at",{ascending:false});
  if(alive)setProducts((data||[]) as Product[]);
 })();return()=>{alive=false}},[session]);

 async function auth(e:FormEvent){e.preventDefault();if(!supabase)return;setBusy(true);setMessage("");try{if(mode==="signup"){const {data,error}=await supabase.auth.signUp({email,password,options:{data:{shop_name:shop}}});if(error)throw error;if(data.session)setSession(data.session);else setMessage("Compte créé. Vérifie ton e-mail pour confirmer l'inscription, puis connecte-toi.");}else{const {data,error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;setSession(data.session)}}catch(err:any){setMessage(err.message||"Une erreur est survenue.")}finally{setBusy(false)}}

 async function saveProfile(e:FormEvent){e.preventDefault();if(!supabase||!session)return;setBusy(true);setMessage("");const slug=(shop.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"boutique")+"-"+session.user.id.slice(0,8);const {error}=await supabase.from("seller_profiles").update({shop_name:shop,slug,city,phone,whatsapp:phone}).eq("id",session.user.id);setBusy(false);setMessage(error?"Erreur : "+error.message:"Boutique enregistrée.");if(!error)setProfile({...profile,shop_name:shop,slug,city,phone,whatsapp:phone})}

 function onPickImage(e:ChangeEvent<HTMLInputElement>){
  const f=e.target.files&&e.target.files[0];
  if(preview)URL.revokeObjectURL(preview);
  if(!f){setImageFile(null);setPreview("");return}
  if(!f.type.startsWith("image/")){setMessage("Choisis un fichier image (photo).");setImageFile(null);setPreview("");return}
  setMessage("");
  setImageFile(f);
  setPreview(URL.createObjectURL(f));
 }

 async function addProduct(e:FormEvent){
  e.preventDefault();
  if(!supabase||!session)return;
  setBusy(true);setMessage("");
  let imageUrl:string|null=null;
  if(imageFile){
   try{
    const blob=await compressImage(imageFile);
    const path=session.user.id+"/"+Date.now()+".jpg";
    const {error:upErr}=await supabase.storage.from(BUCKET).upload(path,blob,{contentType:"image/jpeg",cacheControl:"31536000"});
    if(upErr)throw upErr;
    imageUrl=supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
   }catch(err:any){
    setBusy(false);
    setMessage("Photo non envoyée : "+(err.message||"erreur inconnue"));
    return;
   }
  }
  const {data,error}=await supabase.from("products").insert({seller_id:session.user.id,title,description,category,price_mga:Number(price),image_url:imageUrl,is_active:true}).select("id,title,description,category,price_mga,image_url,is_active").single();
  setBusy(false);
  if(error){setMessage("Impossible de publier : "+error.message);return}
  setProducts([data as Product,...products]);
  setTitle("");setDescription("");setPrice("");
  if(preview)URL.revokeObjectURL(preview);
  setImageFile(null);setPreview("");setFileKey(fileKey+1);
  setMessage("Article publié sur Mivarotra !");
 }

 async function removeProduct(id:string){
  if(!supabase)return;
  const target=products.find(p=>p.id===id);
  const {error}=await supabase.from("products").delete().eq("id",id);
  if(error){setMessage(error.message);return}
  setProducts(products.filter(p=>p.id!==id));
  const url=target&&target.image_url;
  if(url&&url.includes("/"+BUCKET+"/")){
   try{
    const path=decodeURIComponent(url.split("/"+BUCKET+"/")[1].split("?")[0]);
    await supabase.storage.from(BUCKET).remove([path]);
   }catch(_err){}
  }
 }

 async function logout(){await supabase?.auth.signOut();setSession(null);setProfile(null)}

 if(!supabase)return <main className="sellerwrap"><p>La connexion à la base de données n'est pas configurée.</p></main>;
 return <main className="sellerwrap"><div className="sellerbar"><Link href="/" className="backlink"><ArrowLeft size={17}/> Accueil Mivarotra</Link><span className="sellerbrand"><Store size={18}/> MIVAROTRA</span></div><div className="sellerintro"><label>ESPACE VENDEUR</label><h1>Votre boutique,<br/><em>votre activité.</em></h1><p>Créez votre boutique et publiez vos articles pour les faire découvrir partout à Madagascar.</p></div>
 {!session?<form className="sellerpanel authpanel" onSubmit={auth}><h2>{mode==="signup"?"Ouvrir ma boutique":"Connexion vendeur"}</h2><p>{mode==="signup"?"Créez gratuitement votre compte vendeur.":"Retrouvez votre espace vendeur."}</p>{mode==="signup"&&<label>Nom de la boutique<input required minLength={2} value={shop} onChange={e=>setShop(e.target.value)} placeholder="Ex. Boutique Izad"/></label>}<label>Adresse e-mail<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="vous@exemple.com"/></label><label>Mot de passe<input required minLength={6} type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="6 caractères minimum"/></label><button className="sellerprimary" disabled={busy}>{busy?"Patiente…":mode==="signup"?"Créer mon compte":"Me connecter"}</button><button type="button" className="switchmode" onClick={()=>{setMode(mode==="signup"?"login":"signup");setMessage("")}}>{mode==="signup"?"J'ai déjà un compte : me connecter":"Créer un compte vendeur"}</button>{message&&<p className="sellerfeedback">{message}</p>}</form>:<div className="sellercontent"><div className="sellerpanel"><div className="paneltitle"><div><h2>Mes commandes</h2><p>Consultez les demandes de vos clients et suivez votre commission.</p></div><Link className="sellerprimary" href="/vendeur/commandes">Voir les commandes</Link></div></div><div className="sellerpanel"><div className="paneltitle"><div><h2>Ma boutique</h2><p>Les informations visibles par vos clients.</p></div><button className="logout" onClick={logout}><LogOut size={15}/> Déconnexion</button></div><form className="sellerform" onSubmit={saveProfile}><label>Nom de la boutique<input required value={shop||profile?.shop_name||""} onChange={e=>setShop(e.target.value)}/></label><label>Ville<input value={city||profile?.city||""} onChange={e=>setCity(e.target.value)} placeholder="Ex. Toamasina"/></label><label>Téléphone / WhatsApp<input value={phone||profile?.whatsapp||profile?.phone||""} onChange={e=>setPhone(e.target.value)} placeholder="+261…"/></label><button className="sellerprimary" disabled={busy}>Enregistrer ma boutique</button></form></div><div className="sellerpanel"><div className="paneltitle"><div><h2><Plus size={19}/> Publier un article</h2><p>Ajoutez un article à votre catalogue.</p></div></div><form className="sellerform" onSubmit={addProduct}><label>Nom de l'article<input required minLength={3} maxLength={100} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex. Sac à main"/></label><label>Catégorie<select value={category} onChange={e=>setCategory(e.target.value)}>{["Mode","Électronique","Maison","Accessoires","Beauté","Alimentation","Services","Autres"].map(c=><option key={c}>{c}</option>)}</select></label><label>Prix en Ariary<input required type="number" min="0" step="1" value={price} onChange={e=>setPrice(e.target.value)} placeholder="Ex. 45000"/></label><label>Description<textarea rows={3} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Décrivez votre article…"/></label><label>Photo de l'article<input key={fileKey} type="file" accept="image/*" onChange={onPickImage}/></label>{preview&&<img src={preview} alt="Aperçu" style={{width:140,height:140,objectFit:"cover",borderRadius:12}}/>}<button className="sellerprimary" disabled={busy}>{busy?<LoaderCircle size={17}/>:<Plus size={17}/>} {busy?"Envoi en cours…":"Publier l'article"}</button></form></div><div className="sellerpanel"><div className="paneltitle"><div><h2><Package size={19}/> Mes articles ({products.length})</h2><p>Gérez les articles de votre boutique.</p></div></div>{products.length?products.map(p=><div className="sellerproduct" key={p.id}>{p.image_url?<img src={p.image_url} alt=""/>:<div className="sellerplaceholder"><Package/></div>}<div><b>{p.title}</b><small>{p.category} · {fmt(Number(p.price_mga))}</small></div><button aria-label="Supprimer" onClick={()=>removeProduct(p.id)}><Trash2 size={17}/></button></div>):<p className="sellerempty">Vous n'avez pas encore publié d'article.</p>}</div>{message&&<p className="sellerfeedback">{message}</p>}</div>}
 <footer className="sellerfooter">© {new Date().getFullYear()} Mivarotra · Madagascar</footer></main>
}