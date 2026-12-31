import ClassySelect from './ClassySelect';
import React, { useState, useEffect, useMemo } from 'react';
import { Crown, ShieldCheck, Wallet, FileText, Layers, Edit3, Plus, Trash2, X, User, Sparkles, LayoutGrid, Network } from 'lucide-react';
import {DirectorySearch, ContactActions} from './ClassDirectory';
import toast from 'react-hot-toast';
import { dbService } from '../utils/db';
import { canManageClassStructure } from '../utils/permissions';
import ModalPortal from './ModalPortal';

// Helper to get clean 2-letter uppercase monogram initials (e.g. "Arya Ghiffari" -> "AG")
const getInitials = (name) => {
  if (!name || typeof name !== 'string') return '';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
};

export default function ClassStructure({
  currentClass,
  currentUser
}) {
  const [structure, setStructure] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [step,setStep] = useState(0);
  const [divisionSearch, setDivisionSearch] = useState('');
  // View mode: 'map' (Bagan Bergaris / Org Chart) or 'cards' (Daftar Kartu Grid)
  const [viewMode, setViewMode] = useState('map');

  // Editing draft state
  const [draft, setDraft] = useState(null);

  const role = currentClass?.userRole || 'student';
  const isOwner = currentClass?.ownerId === currentUser?.uid;
  const canEdit = canManageClassStructure(role, isOwner);

  // Subscribe to real-time class structure
  useEffect(() => {
    if (!currentClass?.id) return;
    setLoading(true);

    const unsubscribe = dbService.structure.subscribe(currentClass.id, (data) => {
      setStructure(data);
      setLoading(false);
    });

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [currentClass?.id]);

  // Fallback defaults if no structure saved yet in DB
  const resolvedStructure = useMemo(() => {
    const members = currentClass?.members || [];
    const detectedKomti = members.find(m => 
      m && m.role !== 'superadmin' && (m.role === 'komti' || m.role === 'coordinator' || m.userId === currentClass?.ownerId)
    );
    const detectedVice = members.find(m => 
      m && m.role !== 'superadmin' && (m.role === 'vice_komti' || m.role === 'wakil_komti')
    );
    const detectedPjs = members.filter(m => 
      m && m.role !== 'superadmin' && (m.role === 'division_head' || m.role === 'pj')
    );

    // Resolve PJs: from structure.pjs first, then structure.divisions, then detected PJ members
    let rawPjs = [];
    if (Array.isArray(structure?.pjs) && structure.pjs.length > 0) {
      rawPjs = structure.pjs;
    } else if (Array.isArray(structure?.divisions) && structure.divisions.length > 0) {
      rawPjs = structure.divisions.map((d, i) => ({
        id: d.id || `pj_${i}`,
        title: d.title && !d.title.toLowerCase().includes('pengantar') && !d.title.toLowerCase().includes('matematika') && !d.title.toLowerCase().includes('ekonomi') && !d.title.toLowerCase().includes('pendidikan') && !d.title.toLowerCase().includes('prinsip') ? d.title : 'Penanggung Jawab (PJ)',
        name: d.name || d.leaderName || '',
        phone: d.phone || '',
        nim: d.nim || '',
        note: d.note || d.description || 'Penanggung Jawab Kelas',
        memberId: d.memberId || ''
      }));
    } else if (detectedPjs.length > 0) {
      rawPjs = detectedPjs.map((m, i) => ({
        id: `pj_${m.userId || i}`,
        title: 'Penanggung Jawab (PJ)',
        name: m.name || '',
        phone: m.phoneNumber || '',
        nim: m.nim || '',
        note: 'Penanggung Jawab Kelas',
        memberId: m.userId || ''
      }));
    }

    return {
      komti: structure?.komti || {
        name: detectedKomti?.name || '',
        memberId: detectedKomti?.userId || '',
        phone: detectedKomti?.phoneNumber || '',
        nim: detectedKomti?.nim || '',
        note: 'Ketua Tingkat / Koordinator Kelas'
      },
      viceKomti: structure?.viceKomti || {
        name: detectedVice?.name || '',
        memberId: detectedVice?.userId || '',
        phone: detectedVice?.phoneNumber || '',
        nim: detectedVice?.nim || '',
        note: 'Wakil Ketua Tingkat'
      },
      secretaries: Array.isArray(structure?.secretaries) && structure.secretaries.length > 0 ? structure.secretaries : [
        { id: 's1', title: 'Sekretaris 1', name: '', phone: '', nim: '', note: 'Administrasi, surat-menyurat & notulensi kelas' }
      ],
      treasurers: Array.isArray(structure?.treasurers) && structure.treasurers.length > 0 ? structure.treasurers : [
        { id: 'b1', title: 'Bendahara 1', name: '', phone: '', nim: '', note: 'Pengelolaan kas & tagihan kelas' },
        { id: 'b2', title: 'Bendahara 2', name: '', phone: '', nim: '', note: 'Pencatatan kas & rekapitulasi' }
      ],
      pjs: rawPjs,
      divisions: rawPjs,
      updatedAt: structure?.updatedAt || null,
      updatedBy: structure?.updatedBy || null
    };
  }, [structure, currentClass]);

  // Open editor
  const handleOpenEdit = () => {
    setDraft(JSON.parse(JSON.stringify(resolvedStructure)));
    setStep(0);
    setIsEditing(true);
  };

  // Save changes
  const handleSaveStructure = async () => {
    if (!canEdit || !currentClass?.id || saving) return;
    setSaving(true);
    try {
      await dbService.structure.save(currentClass.id, draft, {
        name: currentUser?.displayName || currentUser?.email?.split('@')[0] || 'Pengurus',
        email: currentUser?.email || '',
        role
      });
      toast.success('Struktur organisasi kelas berhasil diperbarui!');
      setIsEditing(false);
    } catch (err) {
      console.error(err);
      toast.error('Gagal menyimpan struktur kelas. Silakan coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  // Draft Mutators
  const updateDraftKomti = (field, val) => {
    setDraft(prev => ({
      ...prev,
      komti: { ...prev.komti, [field]: val }
    }));
  };

  const updateDraftVice = (field, val) => {
    setDraft(prev => ({
      ...prev,
      viceKomti: { ...prev.viceKomti, [field]: val }
    }));
  };

  const updateDraftSecretary = (index, field, val) => {
    setDraft(prev => {
      const nextS = [...(prev.secretaries || [])];
      nextS[index] = { ...nextS[index], [field]: val };
      return { ...prev, secretaries: nextS };
    });
  };

  const addSecretarySlot = () => {
    setDraft(prev => ({
      ...prev,
      secretaries: [
        ...(prev.secretaries || []),
        {
          id: 's_' + Date.now(),
          title: `Sekretaris ${(prev.secretaries?.length || 0) + 1}`,
          name: '',
          phone: '',
          nim: '',
          note: 'Administrasi, surat-menyurat & notulensi kelas'
        }
      ]
    }));
  };

  const removeSecretarySlot = (index) => {
    setDraft(prev => {
      const nextS = (prev.secretaries || []).filter((_, i) => i !== index);
      return { ...prev, secretaries: nextS };
    });
  };

  const updateDraftTreasurer = (index, field, val) => {
    setDraft(prev => {
      const nextT = [...(prev.treasurers || [])];
      nextT[index] = { ...nextT[index], [field]: val };
      return { ...prev, treasurers: nextT };
    });
  };

  const addTreasurerSlot = () => {
    setDraft(prev => ({
      ...prev,
      treasurers: [
        ...(prev.treasurers || []),
        {
          id: 'b_' + Date.now(),
          title: `Bendahara ${(prev.treasurers?.length || 0) + 1}`,
          name: '',
          phone: '',
          nim: '',
          note: 'Pengelolaan keuangan kelas'
        }
      ]
    }));
  };

  const removeTreasurerSlot = (index) => {
    setDraft(prev => {
      const nextT = prev.treasurers.filter((_, i) => i !== index);
      return { ...prev, treasurers: nextT };
    });
  };

  // Draft Mutators for Penanggung Jawab (PJ)
  const updateDraftPj = (index, field, val) => {
    setDraft(prev => {
      const currentList = [...(prev.pjs || prev.divisions || [])];
      currentList[index] = { ...currentList[index], [field]: val };
      return { ...prev, pjs: currentList, divisions: currentList };
    });
  };

  const addPjSlot = () => {
    setDraft(prev => {
      const currentList = [...(prev.pjs || prev.divisions || [])];
      const newPj = {
        id: 'pj_' + Date.now(),
        title: 'Penanggung Jawab (PJ)',
        name: '',
        phone: '',
        nim: '',
        note: 'Penanggung Jawab Kelas'
      };
      const nextP = [...currentList, newPj];
      return { ...prev, pjs: nextP, divisions: nextP };
    });
  };

  const removePjSlot = (index) => {
    setDraft(prev => {
      const currentList = [...(prev.pjs || prev.divisions || [])];
      const nextP = currentList.filter((_, i) => i !== index);
      return { ...prev, pjs: nextP, divisions: nextP };
    });
  };

  // Auto-populate from registered PJ members in the class
  const populateFromRegisteredPjs = () => {
    const pjs = (currentClass?.members || []).filter(m => 
      m && m.role !== 'superadmin' && (m.role === 'division_head' || m.role === 'pj')
    );
    if (pjs.length === 0) {
      toast.error('Tidak ada anggota dengan peran PJ di kelas ini.');
      return;
    }
    const populated = pjs.map((m, i) => ({
      id: 'pj_' + (m.userId || i),
      title: 'Penanggung Jawab (PJ)',
      name: m.name || '',
      phone: m.phoneNumber || '',
      nim: m.nim || '',
      note: 'Penanggung Jawab Kelas',
      memberId: m.userId || ''
    }));

    setDraft(prev => ({
      ...prev,
      pjs: populated,
      divisions: populated
    }));
    toast.success(`Berhasil memuat ${populated.length} Penanggung Jawab (PJ) kelas!`);
  };

  // Auto-fill person info from member selection in editor
  const handleSelectMemberFor = (memberId, targetType, targetIndex = null) => {
    const mem = (currentClass?.members || []).find(m => (m.userId || m.uid || m.id) === memberId);
    if (!mem) return;

    if (targetType === 'komti') {
      setDraft(prev => ({
        ...prev,
        komti: {
          ...prev.komti,
          memberId: mem.userId || mem.uid || '',
          name: mem.name || '',
          phone: mem.phoneNumber || prev.komti.phone || '',
          nim: mem.nim || prev.komti.nim || ''
        }
      }));
    } else if (targetType === 'vice') {
      setDraft(prev => ({
        ...prev,
        viceKomti: {
          ...prev.viceKomti,
          memberId: mem.userId || mem.uid || '',
          name: mem.name || '',
          phone: mem.phoneNumber || prev.viceKomti.phone || '',
          nim: mem.nim || prev.viceKomti.nim || ''
        }
      }));
    } else if (targetType === 'secretary' && targetIndex !== null) {
      updateDraftSecretary(targetIndex, 'name', mem.name || '');
      if (mem.phoneNumber) updateDraftSecretary(targetIndex, 'phone', mem.phoneNumber);
      if (mem.nim) updateDraftSecretary(targetIndex, 'nim', mem.nim);
    } else if (targetType === 'treasurer' && targetIndex !== null) {
      updateDraftTreasurer(targetIndex, 'name', mem.name || '');
      if (mem.phoneNumber) updateDraftTreasurer(targetIndex, 'phone', mem.phoneNumber);
      if (mem.nim) updateDraftTreasurer(targetIndex, 'nim', mem.nim);
    } else if (targetType === 'pj' && targetIndex !== null) {
      updateDraftPj(targetIndex, 'name', mem.name || '');
      if (mem.phoneNumber) updateDraftPj(targetIndex, 'phone', mem.phoneNumber);
      if (mem.nim) updateDraftPj(targetIndex, 'nim', mem.nim);
      updateDraftPj(targetIndex, 'memberId', mem.userId || mem.uid || '');
    }
  };

  const activeMembersList = useMemo(() => {
    return (currentClass?.members || []).filter(m => m && m.role !== 'superadmin');
  }, [currentClass?.members]);

  // Grouped members for quick PJ selection
  const { pjMembers, otherMembers } = useMemo(() => {
    const pjs = [];
    const others = [];
    activeMembersList.forEach(m => {
      if (m.role === 'division_head' || m.role === 'pj') {
        pjs.push(m);
      } else {
        others.push(m);
      }
    });
    return { pjMembers: pjs, otherMembers: others };
  }, [activeMembersList]);

  const groups = [
    ['Komti', Crown, [resolvedStructure.komti]],
    ['Wakil komti', ShieldCheck, [resolvedStructure.viceKomti]],
    ['Sekretaris', FileText, resolvedStructure.secretaries],
    ['Bendahara', Wallet, resolvedStructure.treasurers],
    ['Penanggung jawab', Layers, resolvedStructure.pjs]
  ];
  const query = divisionSearch.trim().toLowerCase();
  const matches = groups.map(([title,Icon,list])=>[title,Icon,list.filter(p=>
    [title,p.title,p.name,p.nim,p.phone,p.note].join(' ').toLowerCase().includes(query))]);
  const count = matches.reduce((sum,[,,list])=>sum+list.length,0);
  const tree = viewMode==='map' && !query;
  const steps = ['Komti','Wakil','Sekretaris','Bendahara','PJ'];
  if (loading) return <p className="cd-empty" role="status">Memuat struktur kelas…</p>;
  return (<div className="cd-page">
    <header className="cd-heading">
      <div><h1>Struktur kelas</h1><p>{currentClass?.name}
        {resolvedStructure.updatedAt && <> · Diperbarui {new Date(resolvedStructure.updatedAt).toLocaleDateString('id-ID',{dateStyle:'medium'})}
          {resolvedStructure.updatedBy?.name && ' oleh '+resolvedStructure.updatedBy.name}</>}
      </p></div>
      {canEdit && <button className="cd-primary" onClick={handleOpenEdit}><Edit3 size={16}/>Edit struktur</button>}
    </header>
    <div className="cd-bar">
      <DirectorySearch value={divisionSearch} onChange={setDivisionSearch} label="Cari nama, NIM, atau jabatan"/>
      <div className="cd-pills">
        <button aria-pressed={tree} onClick={()=>{setDivisionSearch('');setViewMode('map');}}><Network size={16}/>Bagan</button>
        <button aria-pressed={!tree} onClick={()=>setViewMode('cards')}><LayoutGrid size={16}/>Kartu</button>
      </div>
    </div>
    <div className={tree?'cd-tree':'cd-grid'}>
      {matches.map(([title,Icon,list],i)=>list.length>0 &&
        <div key={title} className="cd-tier" data-tier={i}>
          {list.map((p,index)=><article key={p.id || index} className="cd-card">
            <div className="cd-role"><Icon size={16}/>{p.title || title}</div>
            <div className="cd-id"><b className="cd-avatar">{getInitials(p.name) || <User size={20}/>}</b>
              <div><h3>{p.name || 'Belum ditunjuk'}</h3>{p.nim && <small>NIM {p.nim}</small>}</div>
            </div>
            {p.note && <p>{p.note}</p>}
            {(p.name || p.phone) && <ContactActions name={p.name || title} phone={p.phone}
              message={'Halo '+(p.name || '')+', saya mahasiswa dari kelas '+currentClass.name+'. Mohon izin bertanya perihal kelas.'}/>}
          </article>)}
        </div>)}
    </div>
    {!count && <div className="cd-empty">Tidak ada pengurus yang cocok.</div>}
    {!query && !resolvedStructure.pjs.length && <p className="cd-empty">Belum ada penanggung jawab kelas.</p>}
      {/* EDIT MODAL PORTAL (Only for Komti & Wakil Komti) */}
      {canEdit && isEditing && draft && (
        <ModalPortal onClose={() => !saving && setIsEditing(false)} maxWidth="max-w-3xl">
          {/* Modal Dialog Card */}
          <div className="bg-white border border-slate-200 rounded-3xl w-full shadow-2xl flex flex-col max-h-[90vh] overflow-hidden font-sans">
              
              {/* Header */}
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
                    <Edit3 size={18} />
                  </div>
                  <div>
                    <h2 className="font-extrabold text-base text-slate-900">Edit struktur kelas</h2>
                    <p className="text-xs text-slate-500">Langkah {step+1} dari 5 · {steps[step]}</p>
                  </div>
                </div>

                <button
                  aria-label="Tutup editor" disabled={saving}
                  onClick={() => setIsEditing(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
                >
                  <X size={20} />
                </button>
              </div>

              <nav className="cd-steps" aria-label="Langkah pengurus">
                {steps.map((label,i)=><button key={label} disabled={saving} aria-current={step===i?'step':undefined} onClick={()=>setStep(i)}>{label}</button>)}
              </nav>
              <div key={step} className="cd-edit p-3 sm:p-5 overflow-y-auto">
                {step === 0 && (
                <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/70 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                      <Crown size={14} className="text-amber-600" />
                      1. Ketua Tingkat / Komti
                    </span>
                    {activeMembersList.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">Pilih dari anggota:</span>
                        <ClassySelect
                          className="text-xs bg-white border border-amber-200 rounded-lg px-2 py-1 font-semibold text-slate-700 focus:outline-none"
                          onChange={(e) => handleSelectMemberFor(e.target.value, 'komti')}
                          defaultValue=""
                        >
                          <option value="" disabled>-- Pilih Anggota --</option>
                          {activeMembersList.map(m => (
                            <option key={m.userId || m.uid || m.id} value={m.userId || m.uid || m.id}>
                              {m.name || m.email}
                            </option>
                          ))}
                        </ClassySelect>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Nama Lengkap</label>
                      <input
                        type="text"
                        value={draft.komti?.name || ''}
                        onChange={(e) => updateDraftKomti('name', e.target.value)}
                        placeholder="Nama Komti..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">No. WhatsApp / HP</label>
                      <input
                        type="text"
                        value={draft.komti?.phone || ''}
                        onChange={(e) => updateDraftKomti('phone', e.target.value)}
                        placeholder="0812xxxx"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono text-slate-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">NIM (Opsional)</label>
                      <input
                        type="text"
                        value={draft.komti?.nim || ''}
                        onChange={(e) => updateDraftKomti('nim', e.target.value)}
                        placeholder="NIM..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono text-slate-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Catatan / Deskripsi Peran</label>
                    <input
                      type="text"
                      value={draft.komti?.note || ''}
                      onChange={(e) => updateDraftKomti('note', e.target.value)}
                      placeholder="Contoh: Koordinator seluruh kegiatan kelas dan perwakilan mahasiswa"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    />
                  </div>
                </div>

                )}
                {step === 1 && (
                <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-200/70 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-800 flex items-center gap-1.5">
                      <ShieldCheck size={14} className="text-indigo-600" />
                      2. Wakil Komti
                    </span>
                    {activeMembersList.length > 0 && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-500">Pilih dari anggota:</span>
                        <ClassySelect
                          className="text-xs bg-white border border-indigo-200 rounded-lg px-2 py-1 font-semibold text-slate-700 focus:outline-none"
                          onChange={(e) => handleSelectMemberFor(e.target.value, 'vice')}
                          defaultValue=""
                        >
                          <option value="" disabled>-- Pilih Anggota --</option>
                          {activeMembersList.map(m => (
                            <option key={m.userId || m.uid || m.id} value={m.userId || m.uid || m.id}>
                              {m.name || m.email}
                            </option>
                          ))}
                        </ClassySelect>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Nama Lengkap</label>
                      <input
                        type="text"
                        value={draft.viceKomti?.name || ''}
                        onChange={(e) => updateDraftVice('name', e.target.value)}
                        placeholder="Nama Wakil Komti..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-900 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">No. WhatsApp / HP</label>
                      <input
                        type="text"
                        value={draft.viceKomti?.phone || ''}
                        onChange={(e) => updateDraftVice('phone', e.target.value)}
                        placeholder="0812xxxx"
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono text-slate-900 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">NIM (Opsional)</label>
                      <input
                        type="text"
                        value={draft.viceKomti?.nim || ''}
                        onChange={(e) => updateDraftVice('nim', e.target.value)}
                        placeholder="NIM..."
                        className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-mono text-slate-900 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Catatan / Deskripsi Peran</label>
                    <input
                      type="text"
                      value={draft.viceKomti?.note || ''}
                      onChange={(e) => updateDraftVice('note', e.target.value)}
                      placeholder="Contoh: Membantu komti mengelola jadwal dan tugas kelas"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs text-slate-900 focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                    />
                  </div>
                </div>

                )}
                {step === 2 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <FileText size={14} className="text-sky-600" />
                      3. Sekretaris Kelas
                    </span>
                    <button
                      type="button"
                      onClick={addSecretarySlot}
                      className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Plus size={13} />
                      <span>Tambah Sekretaris</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {(draft.secretaries || []).map((sec, idx) => (
                      <div key={sec.id || idx} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={sec.title || ''}
                            onChange={(e) => updateDraftSecretary(idx, 'title', e.target.value)}
                            placeholder="Contoh: Sekretaris 1"
                            className="text-xs font-bold text-slate-800 bg-white px-2 py-1 rounded-lg border border-slate-200 max-w-[150px]"
                          />
                          <div className="flex items-center gap-2">
                            {activeMembersList.length > 0 && (
                              <ClassySelect
                                className="text-[11px] bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-600"
                                onChange={(e) => handleSelectMemberFor(e.target.value, 'secretary', idx)}
                                defaultValue=""
                              >
                                <option value="" disabled>-- Pilih Mahasiswa --</option>
                                {activeMembersList.map(m => (
                                  <option key={m.userId || m.uid || m.id} value={m.userId || m.uid || m.id}>
                                    {m.name || m.email}
                                  </option>
                                ))}
                              </ClassySelect>
                            )}
                            <button
                              type="button"
                              onClick={() => removeSecretarySlot(idx)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                              title="Hapus slot"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={sec.name || ''}
                            onChange={(e) => updateDraftSecretary(idx, 'name', e.target.value)}
                            placeholder="Nama Sekretaris..."
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold"
                          />
                          <input
                            type="text"
                            value={sec.phone || ''}
                            onChange={(e) => updateDraftSecretary(idx, 'phone', e.target.value)}
                            placeholder="No. WhatsApp..."
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={sec.note || ''}
                            onChange={(e) => updateDraftSecretary(idx, 'note', e.target.value)}
                            placeholder="Fokus tugas / catatan..."
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                )}
                {step === 3 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                      <Wallet size={14} className="text-emerald-600" />
                      4. Bendahara Kelas
                    </span>
                    <button
                      type="button"
                      onClick={addTreasurerSlot}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Plus size={13} />
                      <span>Tambah Bendahara</span>
                    </button>
                  </div>

                  <div className="space-y-3">
                    {(draft.treasurers || []).map((tr, idx) => (
                      <div key={tr.id || idx} className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={tr.title || ''}
                            onChange={(e) => updateDraftTreasurer(idx, 'title', e.target.value)}
                            placeholder="Contoh: Bendahara 1"
                            className="text-xs font-bold text-slate-800 bg-white px-2 py-1 rounded-lg border border-slate-200 max-w-[150px]"
                          />
                          <div className="flex items-center gap-2">
                            {activeMembersList.length > 0 && (
                              <ClassySelect
                                className="text-[11px] bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-600"
                                onChange={(e) => handleSelectMemberFor(e.target.value, 'treasurer', idx)}
                                defaultValue=""
                              >
                                <option value="" disabled>-- Pilih Mahasiswa --</option>
                                {activeMembersList.map(m => (
                                  <option key={m.userId || m.uid || m.id} value={m.userId || m.uid || m.id}>
                                    {m.name || m.email}
                                  </option>
                                ))}
                              </ClassySelect>
                            )}
                            <button
                              type="button"
                              onClick={() => removeTreasurerSlot(idx)}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                              title="Hapus slot"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={tr.name || ''}
                            onChange={(e) => updateDraftTreasurer(idx, 'name', e.target.value)}
                            placeholder="Nama Bendahara..."
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold"
                          />
                          <input
                            type="text"
                            value={tr.phone || ''}
                            onChange={(e) => updateDraftTreasurer(idx, 'phone', e.target.value)}
                            placeholder="No. WhatsApp..."
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                          />
                          <input
                            type="text"
                            value={tr.note || ''}
                            onChange={(e) => updateDraftTreasurer(idx, 'note', e.target.value)}
                            placeholder="Fokus tugas / catatan..."
                            className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                )}
                {step === 4 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                        <Layers size={14} className="text-violet-600" />
                        Penanggung jawab kelas
                      </span>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Daftar mahasiswa yang bertugas sebagai Penanggung Jawab / Koordinator Kelas.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={populateFromRegisteredPjs}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Muat otomatis anggota yang memiliki peran PJ di kelas"
                      >
                        <Sparkles size={13} className="text-indigo-600" />
                        <span>Muat Anggota PJ</span>
                      </button>
                      <button
                        type="button"
                        onClick={addPjSlot}
                        className="px-2.5 py-1 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-800 text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Plus size={13} />
                        <span>Tambah PJ</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {((draft.pjs || draft.divisions || []).length === 0) ? (
                      <p className="text-xs text-slate-400 italic bg-slate-50 p-4 rounded-2xl text-center border border-dashed border-slate-200">
                        Belum ada Penanggung Jawab (PJ). Klik tombol "+ Tambah PJ" atau "Muat Anggota PJ" di atas.
                      </p>
                    ) : (
                      (draft.pjs || draft.divisions || []).map((pj, idx) => (
                        <div key={pj.id || idx} className="p-3.5 rounded-2xl bg-violet-50/40 border border-violet-200/80 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="text"
                              value={pj.title || ''}
                              onChange={(e) => updateDraftPj(idx, 'title', e.target.value)}
                              placeholder="Contoh: Penanggung Jawab (PJ)"
                              className="text-xs font-bold text-slate-800 bg-white px-2.5 py-1 rounded-lg border border-slate-200 max-w-[200px]"
                            />
                            <div className="flex items-center gap-2">
                              {activeMembersList.length > 0 && (
                                <ClassySelect
                                  className="text-[10px] bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-700 font-semibold max-w-[150px] truncate"
                                  onChange={(e) => handleSelectMemberFor(e.target.value, 'pj', idx)}
                                  defaultValue=""
                                >
                                  <option value="" disabled>-- Pilih Anggota --</option>
                                  {pjMembers.length > 0 && (
                                    <optgroup label="⭐ Anggota Berperan PJ">
                                      {pjMembers.map(m => (
                                        <option key={m.userId || m.uid || m.id} value={m.userId || m.uid || m.id}>
                                          {m.name || m.email} (PJ)
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  {otherMembers.length > 0 && (
                                    <optgroup label="Mahasiswa Lainnya">
                                      {otherMembers.map(m => (
                                        <option key={m.userId || m.uid || m.id} value={m.userId || m.uid || m.id}>
                                          {m.name || m.email}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                </ClassySelect>
                              )}
                              <button
                                type="button"
                                onClick={() => removePjSlot(idx)}
                                className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer transition-colors"
                                title="Hapus PJ"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              value={pj.name || pj.leaderName || ''}
                              onChange={(e) => updateDraftPj(idx, 'name', e.target.value)}
                              placeholder="Nama Lengkap PJ..."
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold"
                            />
                            <input
                              type="text"
                              value={pj.phone || ''}
                              onChange={(e) => updateDraftPj(idx, 'phone', e.target.value)}
                              placeholder="No. WhatsApp..."
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                            />
                            <input
                              type="text"
                              value={pj.nim || ''}
                              onChange={(e) => updateDraftPj(idx, 'nim', e.target.value)}
                              placeholder="NIM (Opsional)..."
                              className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-mono"
                            />
                          </div>

                          <input
                            type="text"
                            value={pj.note || pj.description || ''}
                            onChange={(e) => updateDraftPj(idx, 'note', e.target.value)}
                            placeholder="Catatan / deskripsi peran (Contoh: Penanggung Jawab Kelas)..."
                            className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs"
                          />
                        </div>
                      ))
                    )}
                  </div>
                </div>

                )}
              </div>
              <div className="flex justify-between gap-2 p-4 border-t border-slate-100">
                <button disabled={saving} onClick={()=>step ? setStep(step-1) : setIsEditing(false)}>{step?'Kembali':'Batal'}</button>
                <button disabled={saving} className="cd-primary" onClick={()=>step===4 ? handleSaveStructure() : setStep(step+1)}>
                  {step===4 ? (saving?'Menyimpan…':'Simpan struktur') : 'Lanjut'}
                </button>
              </div>
            </div>
        </ModalPortal>
      )}

    </div>
  );
}
