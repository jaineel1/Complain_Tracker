import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import { getRole } from '../utils/auth';

const SubmitComplaint = () => {
  const role = getRole() || 'CSE';
  const isCustomer = role === 'CUSTOMER';

  const [text, setText] = useState('');
  const [source, setSource] = useState('web');
  const [mobileNumber, setMobileNumber] = useState('');
  const [imageUrl, setImageUrl] = useState([]);
  const [imagePreview, setImagePreview] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files);
    if (imageUrl.length + files.length > 3) {
      setError("Maximum 3 images allowed. Please remove some or select fewer files.");
      return;
    }
    setError("");
    files.forEach(file => {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImageUrl(prev => [...prev, reader.result]);
        setImagePreview(prev => [...prev, reader.result]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (imageUrl.length + files.length > 3) {
      setError("Maximum 3 images allowed.");
      return;
    }
    setError("");
    files.forEach(file => {
      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onloadend = () => {
          setImageUrl(prev => [...prev, reader.result]);
          setImagePreview(prev => [...prev, reader.result]);
        };
        reader.readAsDataURL(file);
      }
    });
  };

  const removeImage = (index) => {
    setImageUrl(prev => prev.filter((_, i) => i !== index));
    setImagePreview(prev => prev.filter((_, i) => i !== index));
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!text) return;
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const res = await api.post('/api/complaints', {
        text,
        source,
        mobileNumber,
        imageUrl: JSON.stringify(imageUrl)
      });
      setResult(res.data.complaint);
      setText('');
      setMobileNumber('');
      setImageUrl([]);
      setImagePreview([]);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to analyze complaint');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 md:p-12 pb-24 md:pb-12 bg-background animate-in fade-in duration-500">
      <div className="max-w-4xl mx-auto space-y-12">
        <div className="space-y-4">
          <h2 className="text-4xl md:text-5xl font-headline font-black text-on-surface tracking-tighter">
            {isCustomer ? 'How can we help?' : 'Submit Complaint'}
          </h2>
          <p className="text-on-surface-variant font-body text-lg max-w-2xl font-medium">
            {isCustomer
              ? 'Tell us about the issue you are facing. Our AI will prioritize your request immediately.'
              : 'Enter the raw complaint details below. Our AI will instantly categorize and prioritize.'
            }
          </p>
        </div>

        <div className="bg-white rounded-xl p-8 shadow-sm border border-outline-variant/10 space-y-8">
          <form onSubmit={handleAnalyze} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="md:col-span-2 space-y-3">
                <label className="block font-label text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                  {isCustomer ? 'Describe your issue' : 'Raw Complaint Data'}
                </label>
                <textarea
                  className="w-full bg-surface-container-low border-none rounded-2xl p-6 font-body text-on-surface focus:ring-2 focus:ring-primary/20 transition-all resize-none placeholder:text-outline font-medium"
                  placeholder={isCustomer ? "Please explain what happened, including any error messages..." : "Paste or type the customer's exact words here..."}
                  rows="8"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-6">
                {!isCustomer && (
                  <div className="space-y-3">
                    <label className="block font-label text-sm uppercase tracking-wider text-on-surface-variant font-semibold">Source Channel</label>
                    <div className="relative">
                      <select
                        className="w-full appearance-none bg-surface-container border-none rounded-lg p-4 font-body text-on-surface focus:ring-2 focus:ring-primary/20 cursor-pointer"
                        value={source}
                        onChange={(e) => setSource(e.target.value)}
                      >
                        <option value="web">Web Portal</option>
                        <option value="email">Email</option>
                        <option value="call">Phone Call</option>
                        <option value="social">Social Media</option>
                      </select>
                      <span className="material-symbols-outlined absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-on-surface-variant">expand_more</span>
                    </div>
                  </div>
                )}
                <div className="space-y-3">
                  <label className="block font-label text-[10px] font-black uppercase tracking-widest text-on-surface-variant">
                    Mobile Number {isCustomer && <span className="text-error">*</span>}
                  </label>
                  <input
                    className="w-full bg-surface-container-low border-none rounded-2xl p-4 font-body text-on-surface focus:ring-2 focus:ring-primary/20 placeholder:text-outline font-bold"
                    placeholder="+91 XXXXX XXXXX"
                    type="tel"
                    value={mobileNumber}
                    onChange={(e) => setMobileNumber(e.target.value)}
                    required={isCustomer}
                  />
                </div>
                <div className="space-y-3">
                  <div className="flex justify-between items-center">
                    <label className="block font-label text-[10px] font-black uppercase tracking-widest text-on-surface-variant">Image Proof (Optional)</label>
                    <span className={`text-[10px] font-black uppercase tracking-widest ${imageUrl.length >= 3 ? 'text-error' : 'text-primary'}`}>
                      {imageUrl.length} / 3 Images
                    </span>
                  </div>
                  <div className="relative group">
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleFileChange}
                      className="hidden"
                      id="image-upload"
                    />
                    <label
                      htmlFor="image-upload"
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      className={`flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-2xl cursor-pointer transition-all overflow-hidden ${
                        isDragging ? 'border-primary bg-primary/5 scale-[1.02]' : 'border-outline-variant/30 bg-surface-container-lowest'
                      } hover:bg-surface-container-low hover:border-primary/50`}
                    >
                      <div className="flex flex-col items-center gap-2 p-4 text-center">
                        <span className="material-symbols-outlined text-outline text-2xl">add_a_photo</span>
                        <p className="text-[9px] font-black uppercase tracking-widest text-outline">Add Images</p>
                      </div>
                    </label>

                    {imagePreview.length > 0 && (
                      <div className="grid grid-cols-4 gap-2 mt-4">
                        {imagePreview.map((src, idx) => (
                          <div key={idx} className="relative aspect-square group rounded-lg overflow-hidden border border-outline-variant/20">
                            <img src={src} alt={`Preview ${idx}`} className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => removeImage(idx)}
                              className="absolute top-1 right-1 bg-error text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition-opacity"
                            >
                              <span className="material-symbols-outlined text-xs">close</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
            {error && <p className="text-error text-sm font-medium">{error}</p>}
            <div className="pt-4 flex justify-between items-center">
              <p className="text-[10px] text-on-surface-variant font-bold max-w-xs leading-relaxed italic opacity-60">
                {isCustomer ? 'By submitting, you agree to our support terms. Resolution typical within 24h.' : 'Ensure accurate data entry for optimal AI triage.'}
              </p>
              <button
                type="submit"
                disabled={loading}
                className="bg-gradient-to-r from-primary to-primary-container text-white font-headline font-black py-4 px-10 rounded-2xl shadow-xl shadow-primary/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center gap-3 group disabled:opacity-50"
              >
                <span className={`material-symbols-outlined ${loading ? 'animate-spin' : 'group-hover:rotate-12'} transition-transform text-[22px]`}>
                  {loading ? 'sync' : 'verified'}
                </span>
                {loading ? 'Processing...' : (isCustomer ? 'Submit Request' : 'Analyze Case')}
              </button>
            </div>
          </form>
        </div>

        {result && (
          <div className="space-y-6 animate-in slide-in-from-top-4 duration-500">
            <h3 className="text-2xl font-headline font-black text-on-surface flex items-center gap-3 tracking-tighter">
              <span className="material-symbols-outlined text-secondary icon-fill text-3xl">auto_awesome</span>
              Intelligence Results
            </h3>
            <div className="bg-white rounded-[2rem] p-8 shadow-xl border-l-[12px] border-secondary flex flex-col gap-8 relative overflow-hidden">
              <div className="flex flex-wrap gap-4 items-center">
                <div className={`px-4 py-2 rounded-full text-sm font-bold flex items-center gap-2 ${
                  result.priority === 'High' ? 'bg-error-container text-on-error-container' :
                  result.priority === 'Medium' ? 'bg-tertiary-container text-on-tertiary-fixed-variant' :
                  'bg-secondary-container text-on-secondary-container'
                }`}>
                  <span className="material-symbols-outlined text-[16px] icon-fill">warning</span>
                  Priority: {result.priority}
                </div>
                <div className="bg-surface-container px-4 py-2 rounded-full text-sm font-bold border border-outline-variant/20">
                  Category: {result.category}
                </div>
                <div className="bg-surface-container px-4 py-2 rounded-full text-sm font-bold border border-outline-variant/20">
                  Ticket: {result.ticketId}
                </div>
                <div className="ml-auto flex items-center gap-2 text-secondary font-headline font-bold text-lg">
                  <span className="material-symbols-outlined text-[20px] icon-fill">check_circle</span>
                  AI Validated
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="font-headline text-lg font-semibold text-on-surface">AI Analysis Summary</h4>
                <p className="font-body text-on-surface-variant leading-relaxed text-base border-l-2 border-surface-container pl-4">
                  {result.explanation}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-6 border-t border-outline-variant/15">
                <div className="space-y-4">
                  <h4 className="font-headline text-lg font-semibold text-on-surface">Recommended Action</h4>
                  <div className="p-4 bg-surface-container rounded-lg border border-outline-variant/10 text-on-surface font-medium italic">
                    {result.recommendation}
                  </div>
                </div>
                <div className="flex flex-col justify-end gap-3">
                  <Link
                    to={`/complaints/${result.id}`}
                    className="w-full bg-secondary-container text-on-secondary-container font-headline font-semibold py-3 px-4 rounded-md shadow-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[18px]">open_in_new</span>
                    View Case Details
                  </Link>
                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    className="w-full bg-white text-on-surface-variant font-headline font-semibold py-2 px-4 rounded-md border border-outline-variant/20"
                  >
                    Submit Another
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SubmitComplaint;
