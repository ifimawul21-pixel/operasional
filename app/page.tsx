"use client";

import React, { useState, useEffect } from 'react';
import { 
  Camera, CheckCircle2, ArrowLeft, X, Database, AlertCircle, ScanEye, 
  Loader2, Box, Truck, Send, Share2, Scan, LayoutDashboard, 
  PackageCheck, CalendarDays, Search, Trash2, Image as ImageIcon
} from 'lucide-react';

export default function JabbarSuperApp() {
  // STATE NAVIGASI UTAMA
  const [currentView, setCurrentView] = useState('home'); // home | scanner | dashboard
  
  // STATE DATABASE LOKAL & LOADING
  const [qcDatabase, setQcDatabase] = useState([]);
  const [isLoadingDashboard, setIsLoadingDashboard] = useState(false);

  // STATE SCANNER APP
  const [step, setStep] = useState('scanner');
  const [isFetching, setIsFetching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [activeTab, setActiveTab] = useState('qc'); 
  const [selectedItem, setSelectedItem] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [scanInput, setScanInput] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [tempQc, setTempQc] = useState(null);

  // STATE TOAST NOTIFICATION
  const [toast, setToast] = useState({ show: false, msg: '', type: 'error' });
  const showToast = (msg, type = 'error') => {
    setToast({ show: true, msg, type });
    setTimeout(() => setToast({ show: false, msg: '', type: '' }), 3000);
  };

  // ==========================================
  // 1. FETCH DATA DASHBOARD DARI HOSTINGER
  // ==========================================
  const fetchDashboardData = async () => {
    setIsLoadingDashboard(true);
    try {
      const res = await fetch('https://rajasinergi.com/operasional/get_dashboard.php');
      const json = await res.json();
      
      if (json.status === 'success') {
        // Gabungin data QC dan Resi biar rapi di tabel
        const combinedData = json.rekap.map(qc => {
          const relatedResi = json.resi.find(r => r.no_invoice === qc.no_invoice);
          return {
            id: qc.id,
            noInv: qc.no_invoice || 'NO-INV',
            customer: qc.nama_customer || qc.customer || 'Unknown',
            staff: qc.staff_qc || 'Admin',
            waktu: qc.jam || qc.waktu_scan?.split(' ')[1] || '-',
            tanggal: qc.tanggal,
            fotoQc: qc.foto_bukti ? `https://rajasinergi.com/operasional/uploads_qc/${qc.foto_bukti}` : null,
            resi: relatedResi ? relatedResi.no_resi : '',
            fotoResi: relatedResi && relatedResi.foto_resi ? `https://rajasinergi.com/operasional/uploads_resi/${relatedResi.foto_resi}` : null
          };
        });
        setQcDatabase(combinedData);
      }
    } catch (error) {
      showToast("Gagal menarik data Dashboard dari Server", "error");
    } finally {
      setIsLoadingDashboard(false);
    }
  };

  // Trigger fetch saat buka menu dashboard
  useEffect(() => {
    if (currentView === 'dashboard') {
      fetchDashboardData();
    }
  }, [currentView]);

  // ==========================================
  // 2. LOGIKA SCANNER (TARIK DARI API LAMA AA)
  // ==========================================
  const handleScan = async () => {
    if (!scanInput) return showToast("Ketik nomor invoice dulu A!", "error");
    setIsFetching(true); 
    
    try {
      const res = await fetch(`https://rajasinergi.com/operasional/invoice_api.php?inv=${scanInput}`);
      const responseJson = await res.json();
      
      if (responseJson.status === "success") {
        setInvoice(responseJson.data); 
        setStep('invoice'); 
        showToast("Data Ditemukan di Server!", "success");
      } else {
        showToast("Gagal: " + responseJson.message, "error"); 
      }
    } catch (error) {
      showToast("Koneksi ke server API Hostinger gagal!", "error");
    } finally {
      setIsFetching(false); 
    }
  };

  // ==========================================
  // 3. FUNGSI KAMERA (AUTO KOMPRES)
  // ==========================================
  const handleCameraCapture = (e, target) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const img = new Image();
        img.src = reader.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          const MAX_WIDTH = 800; // Kompres gambar biar hostinger gak jebol
          const scaleSize = MAX_WIDTH / img.width;
          canvas.width = MAX_WIDTH;
          canvas.height = img.height * scaleSize;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const base64String = canvas.toDataURL('image/jpeg', 0.7);

          if (target === 'qc') {
            setTempQc({...tempQc, photos: [...tempQc.photos, base64String]});
          } else if (target === 'packing') {
            setInvoice({...invoice, packing: {...invoice.packing, photos: [...invoice.packing.photos, base64String]}});
          } else if (target === 'shipping') {
            setInvoice({...invoice, shipping: {...invoice.shipping, photo: [...invoice.shipping.photo, base64String]}});
          }
        };
      };
      reader.readAsDataURL(file); 
    }
  };

  const openQcModal = (item) => {
    if (invoice.stage !== 'qc') return;
    setSelectedItem(item);
    setTempQc({ status: item.qc.status, photos: [...item.qc.photos], parameters: { ...item.qc.parameters }, note: item.qc.note });
  };
  
  const closeQcModal = () => { setSelectedItem(null); setTempQc(null); };

  const saveItemQc = () => {
    if (!tempQc.status) return showToast("Pilih keputusan: Sesuai (OK) atau Tidak Sesuai!", "error");
    if (tempQc.photos.length === 0) return showToast("Wajib jepret minimal 1 foto aktual barang!", "error");
    setInvoice(prev => ({
      ...prev,
      items: prev.items.map(item => item.id === selectedItem.id ? { ...item, qc: { done: true, ...tempQc } } : item)
    }));
    closeQcModal();
  };

  const isAllQcDone = invoice?.items.every(item => item.qc.done);
  const isPackingValid = invoice?.packing.photos.length > 0 && invoice?.packing.checklist.bubble;
  const isShippingValid = invoice?.shipping.resi !== "" || invoice?.shipping.photo.length > 0;

  // ==========================================
  // 4. SIMPAN HASIL QC KE HOSTINGER
  // ==========================================
  const handleSelesaikanPesanan = async () => {
    setIsSaving(true);
    
    const fotoQCBarang = invoice.items[0]?.qc.photos[0] || "";
    const fotoResiKirim = invoice.shipping.photo[0] || "";

    const payloadSQL = {
      no_inv: invoice.noInv,
      customer: invoice.customer,
      resi: invoice.shipping.resi,
      foto_qc: fotoQCBarang,
      foto_resi: fotoResiKirim
    };

    try {
      const res = await fetch('https://rajasinergi.com/operasional/save_qc.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadSQL)
      });
      
      const textResponse = await res.text(); 
      try {
        const result = JSON.parse(textResponse);
        if(result.status === 'success') {
          setInvoice({...invoice, stage: 'completed', shipping: {...invoice.shipping, done: true}});
          setShowShareModal(true); 
        } else {
          showToast("Gagal simpan ke DB: " + result.message, "error");
        }
      } catch (parseErr) {
        showToast("Server Hostinger Error, Cek PHP nya A", "error"); 
      }
    } catch (err) {
      showToast("Error Jaringan/Internet", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendWA = (noInv, cust, resi) => {
    const waText = `*JABBAR ELECTRONICS REPORT*%0A%0AInv: ${noInv}%0ACustomer: ${cust}%0AResi: ${resi || '-'}%0AStatus: *DIKIRIM*%0A%0ATerima kasih telah berbelanja di Jabbar Electronics.`;
    window.open(`https://wa.me/?text=${waText}`, '_blank');
  };

  // ==========================================
  // RENDER UTAMA
  // ==========================================
  return (
    <div className="min-h-screen bg-slate-200 font-sans text-slate-800">
      
      {/* GLOBAL TOAST NOTIFICATION */}
      {toast.show && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-full shadow-2xl text-white font-bold text-sm flex items-center gap-2 animate-in slide-in-from-top-10 fade-in ${toast.type === 'error' ? 'bg-red-500' : 'bg-green-500'}`}>
          {toast.type === 'error' ? <AlertCircle size={18}/> : <CheckCircle2 size={18}/>}
          {toast.msg}
        </div>
      )}

      {/* VIEW: HOME MENU */}
      {currentView === 'home' && (
        <div className="flex items-center justify-center min-h-screen bg-gradient-to-br from-blue-900 to-slate-900 p-4">
          <div className="w-full max-w-md bg-white p-8 rounded-3xl shadow-2xl text-center space-y-8 animate-in zoom-in-95">
            <div className="w-24 h-24 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner rotate-3">
              <ScanEye size={48} />
            </div>
            <div>
              <h1 className="text-2xl font-black text-slate-800 uppercase tracking-widest">Jabbar SuperApp</h1>
              <p className="text-slate-500 text-sm mt-2">Pilih modul operasional yang ingin Anda buka.</p>
            </div>
            
            <div className="space-y-4">
              <button onClick={() => setCurrentView('scanner')} className="w-full bg-blue-600 hover:bg-blue-700 text-white p-4 rounded-2xl font-bold flex items-center gap-4 shadow-lg shadow-blue-600/30 transition-all hover:scale-[1.02]">
                <div className="bg-white/20 p-2 rounded-lg"><Scan size={24}/></div>
                <div className="text-left">
                  <p className="text-lg">Scanner Operasional</p>
                  <p className="text-[10px] font-normal opacity-80 uppercase tracking-wider">Modul Staf Gudang</p>
                </div>
              </button>
              
              <button onClick={() => setCurrentView('dashboard')} className="w-full bg-slate-800 hover:bg-slate-900 text-white p-4 rounded-2xl font-bold flex items-center gap-4 shadow-lg shadow-slate-900/30 transition-all hover:scale-[1.02]">
                <div className="bg-white/20 p-2 rounded-lg"><LayoutDashboard size={24}/></div>
                <div className="text-left">
                  <p className="text-lg">Dashboard Marketing</p>
                  <p className="text-[10px] font-normal opacity-80 uppercase tracking-wider">Laporan QC & Resi Asli</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW: SCANNER GUDANG */}
      {currentView === 'scanner' && (
        <div className="w-full max-w-xl mx-auto bg-slate-100 min-h-screen relative shadow-2xl pb-24">
          <header className="bg-slate-900 text-white p-4 sticky top-0 z-20 flex items-center gap-3 shadow-md">
            <button onClick={() => {
              if(step === 'invoice') { setStep('scanner'); setInvoice(null); }
              else if(step === 'scanner') setCurrentView('home');
            }} className="p-1.5 bg-slate-800 rounded-lg hover:bg-slate-700">
              <ArrowLeft size={18} />
            </button>
            <h1 className="font-bold tracking-wider flex items-center gap-2">JABBAR <span className="font-light text-blue-400">SCANNER</span></h1>
          </header>

          <main className="p-4">
            {step === 'scanner' && (
              <div className="mt-10 bg-white p-6 rounded-3xl shadow-sm text-center animate-in fade-in slide-in-from-right-4">
                <h2 className="text-xl font-bold text-slate-800 mb-6">Proses Pesanan Baru</h2>
                <div className="w-full space-y-4">
                  <input 
                    type="text" 
                    placeholder="Ketik Nomor Invoice..."
                    className="w-full border-2 border-slate-200 rounded-2xl p-4 text-center font-mono uppercase focus:border-blue-500 focus:outline-none text-lg"
                    value={scanInput}
                    onChange={(e) => setScanInput(e.target.value.toUpperCase())}
                  />
                  <button onClick={handleScan} disabled={isFetching} className={`w-full font-bold py-4 rounded-2xl shadow-lg flex items-center justify-center gap-2 transition-all ${isFetching ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 text-white'}`}>
                    {isFetching ? <Loader2 size={20} className="animate-spin" /> : <Database size={20} />}
                    {isFetching ? 'Menarik Data...' : 'Tarik Data Dari SQL Server'}
                  </button>
                </div>
              </div>
            )}

            {/* HALAMAN 2: WORKFLOW (QC -> PACK -> SHIP) */}
            {step === 'invoice' && invoice && (
              <div className="space-y-4 animate-in fade-in duration-300">
                <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-sm flex justify-between items-start">
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Customer</p>
                    <p className="font-bold text-slate-900">{invoice.customer}</p>
                    <span className="inline-block mt-1 bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider">{invoice.kurir}</span>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">No Invoice</p>
                    <p className="font-bold font-mono text-blue-700">{invoice.noInv}</p>
                  </div>
                </div>

                <div className="bg-white p-4 shadow-sm rounded-2xl border border-slate-200 flex justify-between relative">
                  <div className="absolute top-1/2 left-10 right-10 h-1.5 bg-slate-100 -translate-y-1/2 z-0 rounded-full"></div>
                  <div className="absolute top-1/2 left-10 right-10 h-1.5 bg-blue-500 -translate-y-1/2 z-0 transition-all duration-700 rounded-full" style={{ width: invoice.stage === 'qc' ? '0%' : invoice.stage === 'packing' ? '50%' : '100%' }}></div>
                  {['qc', 'packing', 'shipping'].map((stage, idx) => {
                    const isActive = activeTab === stage;
                    const isDone = (stage === 'qc' && isAllQcDone) || (stage === 'packing' && invoice.packing.done) || (stage === 'shipping' && invoice.shipping.done);
                    const isLocked = (stage === 'packing' && !isAllQcDone) || (stage === 'shipping' && !invoice.packing.done);
                    return (
                      <div key={stage} onClick={() => !isLocked && setActiveTab(stage)} className={`relative z-10 flex flex-col items-center gap-2 ${isLocked ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}>
                        <div className={`w-12 h-12 rounded-full flex items-center justify-center font-bold border-4 transition-all duration-300 ${isActive ? 'bg-blue-600 border-blue-100 text-white shadow-lg shadow-blue-500/40 scale-110' : isDone ? 'bg-green-500 border-green-100 text-white' : 'bg-white border-slate-200 text-slate-400'}`}>
                          {isDone && !isActive ? <CheckCircle2 size={20}/> : idx + 1}
                        </div>
                        <span className={`text-[10px] font-black uppercase tracking-wider ${isActive ? 'text-blue-700' : 'text-slate-400'}`}>{stage === 'shipping' ? 'Kirim' : stage}</span>
                      </div>
                    );
                  })}
                </div>

                {/* TAB 1: QC */}
                {activeTab === 'qc' && (
                  <div className="animate-in slide-in-from-left-4">
                    <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                      <div className="bg-slate-50 border-b border-slate-200 p-4 flex justify-between items-center">
                        <h3 className="font-bold text-sm text-slate-700 flex items-center gap-2"><ScanEye size={18} className="text-blue-500"/> Validasi Barang (QC)</h3>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {invoice.items.map((item) => (
                          <div key={item.id} onClick={() => openQcModal(item)} className={`p-4 flex items-center gap-4 cursor-pointer transition-colors ${item.qc.done ? (item.qc.status === 'sesuai' ? 'bg-green-50/50' : 'bg-red-50/50') : 'bg-white hover:bg-slate-50'}`}>
                            <div className="w-14 h-14 rounded-xl bg-slate-200 overflow-hidden border border-slate-300 shrink-0 shadow-sm">
                              <img src={item.refPhotos?.[0] || "https://images.unsplash.com/photo-1518770660439-4636190af475?w=150"} alt="Ref" className="w-full h-full object-cover" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="font-bold text-slate-800 truncate">{item.partNumber}</p>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded text-[10px] font-black tracking-wider border border-slate-200">QTY: {item.qty}</span>
                                {item.qc.done && (<span className={`text-[10px] font-bold flex items-center gap-1 ${item.qc.status === 'sesuai' ? 'text-green-600' : 'text-red-600'}`}>{item.qc.status === 'sesuai' ? <><CheckCircle2 size={12}/> OK</> : <><AlertCircle size={12}/> Bermasalah</>}</span>)}
                              </div>
                            </div>
                            <div className="shrink-0">{!item.qc.done ? (<div className="bg-blue-100 text-blue-700 px-3 py-2 rounded-lg text-xs font-bold animate-pulse">QC</div>) : (<ArrowLeft className="rotate-180 text-slate-300" size={16}/>)}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    {isAllQcDone && invoice.stage === 'qc' && (
                      <button onClick={() => {setInvoice({...invoice, stage: 'packing'}); setActiveTab('packing');}} className="w-full mt-4 bg-slate-900 hover:bg-black text-white font-bold py-4 rounded-2xl shadow-lg flex justify-center items-center gap-2 transition-all">
                        Selesai QC, Lanjut Packing <ArrowLeft className="rotate-180" size={18} />
                      </button>
                    )}
                  </div>
                )}

                {/* TAB 2: PACKING */}
                {activeTab === 'packing' && (
                  <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-5 animate-in slide-in-from-right-4">
                    <h3 className="font-bold flex items-center gap-2 border-b border-slate-100 pb-3"><Box size={20} className="text-orange-500"/> Checklist Packing</h3>
                    <div className="space-y-3">
                      <label className="flex items-center gap-3 p-4 border border-slate-200 rounded-xl cursor-pointer hover:bg-orange-50 transition-colors"><input type="checkbox" checked={invoice.packing.checklist.bubble} onChange={(e) => setInvoice({ ...invoice, packing: { ...invoice.packing, checklist: { ...invoice.packing.checklist, bubble: e.target.checked } } })} className="w-6 h-6 accent-orange-500 rounded" /> <span className="text-sm font-bold text-slate-700">Gunakan Extra Bubble Wrap</span></label>
                    </div>
                    <div>
                      <p className="font-bold text-sm mb-3">Foto Dus Luar</p>
                      <div className="flex gap-3 overflow-x-auto pb-2">
                        {invoice.packing.photos.map((url, i) => (<div key={i} className="w-28 h-28 shrink-0 rounded-xl overflow-hidden border shadow-sm"><img src={url} className="w-full h-full object-cover"/></div>))}
                        {invoice.packing.photos.length < 1 && (
                          <>
                            <input type="file" accept="image/*" capture="environment" id="packCam" className="hidden" onChange={(e) => handleCameraCapture(e, 'packing')} />
                            <label htmlFor="packCam" className="w-28 h-28 shrink-0 border-2 border-dashed border-orange-300 rounded-xl flex flex-col justify-center items-center text-orange-500 cursor-pointer bg-orange-50 hover:bg-orange-100">
                              <Camera size={28} /> <span className="text-[10px] font-bold mt-2">Kamera</span>
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                    {invoice.stage === 'packing' && (
                      <button onClick={() => {setInvoice({...invoice, stage: 'shipping', packing: {...invoice.packing, done: true}}); setActiveTab('shipping');}} disabled={!isPackingValid} className={`w-full py-4 rounded-2xl font-bold flex justify-center items-center gap-2 mt-6 transition-all ${isPackingValid ? 'bg-slate-900 text-white shadow-lg' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}>
                        Lanjut ke Proses Ekspedisi <ArrowLeft className="rotate-180" size={18} />
                      </button>
                    )}
                  </div>
                )}

                {/* TAB 3: SHIPPING */}
                {activeTab === 'shipping' && (
                  <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-5 animate-in slide-in-from-right-4">
                    <h3 className="font-bold flex items-center gap-2 border-b border-slate-100 pb-3"><Truck size={20} className="text-blue-500"/> Input Resi Ekspedisi</h3>
                    <div>
                      <input type="text" value={invoice.shipping.resi} onChange={(e) => setInvoice({...invoice, shipping: {...invoice.shipping, resi: e.target.value}})} placeholder="Ketik Resi / Plat Ojol..." className="w-full border-2 border-slate-200 rounded-xl p-4 uppercase font-bold text-slate-800 focus:border-blue-500 focus:outline-none" />
                    </div>
                    <div>
                      <p className="font-bold text-sm mb-3">Foto Resi Tertempel</p>
                      <div className="flex gap-3">
                        {invoice.shipping.photo.map((url, i) => (<div key={i} className="w-28 h-28 rounded-xl overflow-hidden border shadow-sm"><img src={url} className="w-full h-full object-cover"/></div>))}
                        {invoice.shipping.photo.length === 0 && (
                          <>
                            <input type="file" accept="image/*" capture="environment" id="shipCam" className="hidden" onChange={(e) => handleCameraCapture(e, 'shipping')} />
                            <label htmlFor="shipCam" className="w-28 h-28 border-2 border-dashed border-blue-300 rounded-xl flex flex-col justify-center items-center text-blue-500 cursor-pointer bg-blue-50 hover:bg-blue-100">
                              <Camera size={28} /> <span className="text-[10px] font-bold mt-2">Kamera</span>
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                    
                    {invoice.stage !== 'completed' && (
                      <button onClick={handleSelesaikanPesanan} disabled={!isShippingValid || isSaving} className={`w-full py-4 rounded-2xl font-bold flex justify-center items-center gap-2 mt-6 transition-all ${(!isShippingValid || isSaving) ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-green-600 hover:bg-green-700 text-white shadow-lg shadow-green-600/30'}`}>
                        {isSaving ? <Loader2 size={18} className="animate-spin" /> : <Database size={18}/>} 
                        {isSaving ? 'Menyimpan ke Server...' : 'Selesaikan & Upload ke Server'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </main>

          {/* MODAL QC ITEM */}
          {selectedItem && tempQc && (
            <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
              <div className="bg-white w-full max-w-lg max-h-[95vh] rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col animate-in slide-in-from-bottom-8">
                <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-white rounded-t-3xl">
                  <div>
                    <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Validasi Part</p>
                    <h2 className="font-bold text-xl text-slate-800">{selectedItem.partNumber}</h2>
                  </div>
                  <button onClick={closeQcModal} className="w-10 h-10 bg-slate-100 hover:bg-slate-200 rounded-full flex items-center justify-center text-slate-600"><X size={20}/></button>
                </div>

                <div className="p-5 overflow-y-auto flex-1 bg-slate-50/50 space-y-6">
                  <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
                    <div className="mb-4">
                      <p className="font-bold text-sm text-slate-700 flex items-center gap-2 mb-2"><Database size={16} className="text-purple-500" /> Database GNW</p>
                      <div className="aspect-[21/9] bg-slate-900 rounded-xl overflow-hidden relative">
                        <img src={selectedItem.refPhotos?.[0] || "https://images.unsplash.com/photo-1518770660439-4636190af475?w=150"} className="w-full h-full object-cover opacity-90" alt="Master" />
                        <span className="absolute top-2 right-2 bg-purple-600 text-white text-[10px] font-black px-2 py-1 rounded">MASTER</span>
                      </div>
                    </div>
                    <div className="relative flex justify-center items-center my-4">
                      <div className="w-full h-px bg-slate-200 absolute"></div>
                      <span className="bg-white px-3 text-xs font-black text-slate-400 relative z-10 uppercase">VS</span>
                    </div>
                    <div>
                      <div className="flex justify-between items-center mb-3">
                        <p className="font-bold text-sm text-slate-700 flex items-center gap-2"><Camera size={16} className="text-blue-500" /> Fisik Aktual</p>
                      </div>
                      <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
                        {tempQc.photos.map((url, idx) => (
                          <div key={idx} className="w-24 h-24 shrink-0 rounded-xl bg-slate-200 relative overflow-hidden border shadow-sm snap-center">
                            <img src={url} className="w-full h-full object-cover"/>
                            <button onClick={() => setTempQc({...tempQc, photos: tempQc.photos.filter((_, i) => i !== idx)})} className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1"><X size={12}/></button>
                          </div>
                        ))}
                        {tempQc.photos.length < 3 && (
                          <>
                            <input type="file" accept="image/*" capture="environment" id="qcCam" className="hidden" onChange={(e) => handleCameraCapture(e, 'qc')} />
                            <label htmlFor="qcCam" className="w-24 h-24 shrink-0 border-2 border-dashed border-blue-300 rounded-xl flex flex-col items-center justify-center text-blue-500 cursor-pointer bg-blue-50 hover:bg-blue-100 snap-center">
                              <Camera size={24} className="mb-1" />
                            </label>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button onClick={() => setTempQc({...tempQc, status: 'sesuai'})} className={`py-4 rounded-2xl border-2 font-black text-sm transition-all ${tempQc.status === 'sesuai' ? 'bg-green-500 border-green-500 text-white shadow-lg shadow-green-500/30' : 'bg-white border-slate-200 text-slate-500 hover:border-green-300'}`}>✅ OK</button>
                    <button onClick={() => setTempQc({...tempQc, status: 'tidak_sesuai'})} className={`py-4 rounded-2xl border-2 font-black text-sm transition-all ${tempQc.status === 'tidak_sesuai' ? 'bg-red-500 border-red-500 text-white shadow-lg shadow-red-500/30' : 'bg-white border-slate-200 text-slate-500 hover:border-red-300'}`}>❌ REJECT</button>
                  </div>
                  {tempQc.status === 'tidak_sesuai' && (
                    <textarea value={tempQc.note} onChange={(e) => setTempQc({...tempQc, note: e.target.value})} placeholder="Wajib isi! Alasan Reject..." className="w-full border-2 border-red-200 bg-red-50 text-red-900 rounded-xl p-4 text-sm focus:outline-none" rows="2"></textarea>
                  )}
                </div>

                <div className="p-4 bg-white rounded-b-3xl border-t border-slate-100">
                  <button onClick={saveItemQc} className="w-full bg-slate-900 hover:bg-black text-white font-bold py-4 rounded-2xl shadow-lg">Simpan QC Item</button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL BERHASIL UPLOAD KE SERVER */}
          {showShareModal && (
            <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in">
              <div className="bg-white w-full max-w-sm rounded-3xl p-8 text-center space-y-5 shadow-2xl">
                <div className="w-24 h-24 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto shadow-inner"><CheckCircle2 size={48} /></div>
                <h2 className="font-black text-2xl text-slate-800">Tersimpan ke Server!</h2>
                <p className="text-sm text-slate-500 font-medium">Invoice <b className="text-slate-800">{invoice?.noInv}</b> selesai diproses. Data sudah ada di Dashboard Tim Marketing.</p>
                <div className="space-y-3 pt-4">
                  <button onClick={() => {
                      setShowShareModal(false);
                      setInvoice(null);
                      setScanInput('');
                      setStep('scanner');
                      setCurrentView('dashboard'); 
                  }} className="w-full py-4 font-bold text-white bg-blue-600 rounded-xl hover:bg-blue-700 flex items-center justify-center gap-2 shadow-lg">
                    <LayoutDashboard size={20}/> Lihat Dashboard Marketing
                  </button>
                  <button onClick={() => {
                      setShowShareModal(false);
                      setInvoice(null);
                      setScanInput('');
                      setStep('scanner');
                  }} className="w-full py-3 font-bold text-slate-500 bg-slate-100 rounded-xl hover:bg-slate-200">
                    Scan Invoice Lain
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==========================================
          VIEW: DASHBOARD MARKETING (HASIL QC ASLI)
      ========================================== */}
      {currentView === 'dashboard' && (
        <div className="min-h-screen bg-slate-50">
          <header className="bg-slate-900 text-white h-16 flex items-center justify-between px-6 sticky top-0 z-30 shadow-md">
            <div className="flex items-center gap-4">
              <button onClick={() => setCurrentView('home')} className="p-2 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-300">
                <ArrowLeft size={20} />
              </button>
              <h1 className="font-black tracking-wider flex items-center gap-2 text-lg">
                JABBAR <span className="font-light text-blue-400">MARKETING</span>
              </h1>
            </div>
            <div className="flex gap-2">
              <button onClick={fetchDashboardData} className="bg-blue-600 px-4 py-1.5 rounded-md flex items-center gap-2 text-sm font-medium hover:bg-blue-700">
                {isLoadingDashboard ? <Loader2 size={16} className="animate-spin"/> : "Refresh Data"}
              </button>
            </div>
          </header>

          <div className="max-w-6xl mx-auto p-6 space-y-6">
            <div className="text-sm font-medium text-slate-500 uppercase tracking-widest mb-2">Laporan Real-Time Ekspedisi</div>
            
            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex justify-between items-center relative overflow-hidden">
                <div className="relative z-10">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Total Paket Selesai</p>
                  <h2 className="text-5xl font-black text-blue-600">{isLoadingDashboard ? '...' : qcDatabase.length}</h2>
                </div>
                <PackageCheck size={80} className="text-blue-50 absolute right-4 -bottom-4 rotate-12 z-0" />
              </div>
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex justify-between items-center relative overflow-hidden">
                <div className="relative z-10">
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Status Server</p>
                  <h2 className="text-2xl mt-2 font-black text-green-500 flex items-center gap-2">
                    <span className="relative flex h-4 w-4"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span><span className="relative inline-flex rounded-full h-4 w-4 bg-green-500"></span></span> LIVE
                  </h2>
                </div>
                <Database size={80} className="text-green-50 absolute right-4 -bottom-4 -rotate-12 z-0" />
              </div>
            </div>

            {/* TABEL LOG OPERASIONAL */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2"><LayoutDashboard className="text-blue-500"/> Log Operasional QC (Real Database)</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 border-b border-slate-100 text-slate-500">
                    <tr>
                      <th className="px-6 py-4 font-bold text-xs uppercase tracking-wider">No</th>
                      <th className="px-6 py-4 font-bold text-xs uppercase tracking-wider">No Invoice</th>
                      <th className="px-6 py-4 font-bold text-xs uppercase tracking-wider">Nama Customer</th>
                      <th className="px-6 py-4 font-bold text-xs uppercase tracking-wider">Waktu Scan</th>
                      <th className="px-6 py-4 font-bold text-xs uppercase tracking-wider text-center">Bukti QC Asli</th>
                      <th className="px-6 py-4 font-bold text-xs uppercase tracking-wider">Kirim Laporan WA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {isLoadingDashboard ? (
                      <tr><td colSpan="6" className="py-12 text-center text-blue-500"><Loader2 size={32} className="animate-spin mx-auto"/></td></tr>
                    ) : qcDatabase.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="py-12 text-center text-slate-400">
                          <Box size={48} className="mx-auto mb-3 opacity-20"/>
                          <p>Data belum ada dari server Hostinger.</p>
                        </td>
                      </tr>
                    ) : (
                      qcDatabase.map((row, index) => (
                        <tr key={row.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-6 py-4 font-medium text-slate-600">{index + 1}</td>
                          <td className="px-6 py-4 font-mono font-bold text-blue-600">{row.noInv}</td>
                          <td className="px-6 py-4 font-bold text-slate-800">{row.customer}</td>
                          <td className="px-6 py-4 text-slate-500 flex items-center gap-2"><CheckCircle2 size={14} className="text-green-500"/> {row.tanggal} {row.waktu}</td>
                          <td className="px-6 py-4 text-center">
                            {row.fotoQc ? (
                               <a href={row.fotoQc} target="_blank" rel="noreferrer" className="inline-block w-12 h-12 rounded border border-slate-200 overflow-hidden cursor-pointer hover:scale-110 transition-transform">
                                 <img src={row.fotoQc} className="w-full h-full object-cover" alt="QC"/>
                               </a>
                            ) : <span className="text-[10px] text-slate-400 bg-slate-100 px-2 py-1 rounded">Tidak ada foto</span>}
                          </td>
                          <td className="px-6 py-4">
                            <button onClick={() => handleSendWA(row.noInv, row.customer, row.resi)} className="px-3 py-1.5 bg-green-50 text-green-600 hover:bg-green-100 font-bold rounded-lg text-xs flex items-center gap-1 transition-colors"><Share2 size={12}/> Kirim WA</button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* GALERI RESI ASLI */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex justify-between items-center">
                <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2"><ImageIcon className="text-blue-500"/> Galeri Resi (Tarik Dari Folder uploads_resi)</h3>
              </div>
              <div className="p-6 bg-slate-50/50 min-h-[300px]">
                {isLoadingDashboard ? (
                  <div className="flex justify-center py-20"><Loader2 size={40} className="animate-spin text-blue-500"/></div>
                ) : qcDatabase.filter(r => r.fotoResi).length === 0 ? (
                  <div className="flex justify-center py-10">
                     <div className="w-48 h-64 border-2 border-dashed border-slate-300 rounded-2xl flex flex-col items-center justify-center text-slate-400 bg-white">
                        <ImageIcon size={48} className="mb-2 opacity-50"/>
                        <span className="text-xs font-bold uppercase tracking-widest">Kosong</span>
                     </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {qcDatabase.filter(r => r.fotoResi).map((row) => (
                      <div key={row.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-shadow group relative">
                        <div className="p-3 border-b border-slate-100 flex justify-between items-center bg-white">
                          <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1"><CheckCircle2 size={10} className="text-green-500"/> {row.waktu}</span>
                        </div>
                        <a href={row.fotoResi} target="_blank" rel="noreferrer" className="block aspect-[3/4] bg-slate-100 relative cursor-zoom-in">
                          <img src={row.fotoResi} className="w-full h-full object-cover" alt="Resi"/>
                          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors"></div>
                        </a>
                        <div className="p-2 bg-slate-900 text-white text-center text-[10px] font-mono font-bold tracking-wider flex items-center justify-center gap-1">
                          <Truck size={12}/> {row.resi || "NO RESI"}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}