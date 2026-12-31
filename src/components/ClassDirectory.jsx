import React, {useState} from 'react';
import {Check, Copy, MessageCircle, Search, X} from 'lucide-react';
import toast from 'react-hot-toast';
import './classDirectory.css';

export function DirectorySearch({value, onChange, label}) {
  return <label className="cd-search">
    <Search size={17}/>
    <input type="search" aria-label={label} placeholder={label} value={value} onChange={e=>onChange(e.target.value)}/>
    {value && <button type="button" aria-label="Hapus pencarian" onClick={()=>onChange('')}><X size={16}/></button>}
  </label>;
}

export function ContactActions({phone, number, message, name, children}) {
  const [copied,setCopied] = useState(false);
  const digits = String(number || phone || '').replace(/\D/g,'').replace(/^0/,'62').replace(/^8/,'628');
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(phone));
      setCopied(true);
      setTimeout(()=>setCopied(false),1800);
    } catch { toast.error('Gagal menyalin. Pilih nomor untuk menyalin manual.'); }
  }
  return <footer className="cd-contact">
    {phone && digits ? <>
      <button type="button" onClick={copy} aria-label={'Salin nomor '+name} title="Salin nomor">
        {copied?<Check size={15}/>:<Copy size={15}/>} {copied?'Disalin':phone}
      </button>
      <a href={'https://wa.me/'+digits+'?text='+encodeURIComponent(message)} target="_blank" rel="noopener noreferrer" aria-label={'WhatsApp '+name}><MessageCircle size={15}/>WhatsApp</a>
    </> : <><span>Nomor belum tersedia</span>{children}</>}
  </footer>;
}
