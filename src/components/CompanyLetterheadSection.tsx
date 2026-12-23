import React, { useState } from 'react';
import { Building2, Upload, Sparkles, AlertCircle, FileText } from 'lucide-react';
import { CompanyLetterhead } from '../types';

interface CompanyLetterheadSectionProps {
  companyInfo: CompanyLetterhead;
  onChange: (updated: CompanyLetterhead) => void;
  onAutoParse: (text?: string, imageBase64?: string, mimeType?: string) => Promise<void>;
  isLoading: boolean;
}

export const CompanyLetterheadSection: React.FC<CompanyLetterheadSectionProps> = ({
  companyInfo,
  onChange,
  onAutoParse,
  isLoading,
}) => {
  const [activeTab, setActiveTab] = useState<'form' | 'ocr' | 'rawText'>('form');
  const [rawText, setRawText] = useState(companyInfo.rawText || '');
  const [imagePreview, setImagePreview] = useState<string | null>(companyInfo.logoUrl || null);

  const handleInputChange = (field: keyof CompanyLetterhead, value: string) => {
    onChange({
      ...companyInfo,
      [field]: value,
    });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setImagePreview(base64);
        onChange({ ...companyInfo, logoUrl: base64 });
        onAutoParse(undefined, base64, file.type);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleTextOCRSubmit = () => {
    if (rawText.trim()) {
      onChange({ ...companyInfo, rawText });
      onAutoParse(rawText);
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-[0_1px_2px_rgb(15_23_42/0.04),0_8px_24px_-12px_rgb(15_23_42/0.10)] border border-slate-200/80 overflow-hidden">
      <div className="bg-slate-50 border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-brand-50 text-brand-700 ring-1 ring-brand-100 rounded-lg">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-800">
              1. Company letterhead
            </h2>
            <p className="text-xs text-slate-500">
              The company that makes the product, as on your letterhead. It appears at the top of the SOI. You can also upload a photo of the letterhead.
            </p>
          </div>
        </div>

        <div className="w-full sm:w-auto grid grid-cols-3 sm:flex bg-slate-200/80 p-1 rounded-lg text-xs font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActiveTab('form')}
            className={`px-2 sm:px-3 py-1.5 rounded-md transition whitespace-nowrap ${
              activeTab === 'form'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'hover:text-slate-900'
            }`}
          >
            <span className="sm:hidden">Type it</span><span className="hidden sm:inline">Form Details</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ocr')}
            className={`px-2 sm:px-3 py-1.5 rounded-md transition flex items-center justify-center gap-1 whitespace-nowrap ${
              activeTab === 'ocr'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'hover:text-slate-900'
            }`}
          >
            <Upload className="hidden sm:block w-3.5 h-3.5 text-brand-600" />
            <span><span className="sm:hidden">Photo</span><span className="hidden sm:inline">Upload Image</span></span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('rawText')}
            className={`px-2 sm:px-3 py-1.5 rounded-md transition flex items-center justify-center gap-1 whitespace-nowrap ${
              activeTab === 'rawText'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'hover:text-slate-900'
            }`}
          >
            <FileText className="hidden sm:block w-3.5 h-3.5 text-brand-600" />
            <span><span className="sm:hidden">Paste text</span><span className="hidden sm:inline">Paste Letterhead</span></span>
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6">
        {activeTab === 'ocr' && (
          <div className="mb-6 p-4 bg-brand-50/70 border border-brand-200 rounded-lg">
            <div className="flex items-start space-x-3">
              <Sparkles className="w-5 h-5 text-brand-600 mt-0.5 shrink-0" />
              <div className="flex-1">
                <h3 className="text-sm font-medium text-brand-900">
                  AI Letterhead OCR Extraction
                </h3>
                <p className="text-xs text-brand-700 mt-1">
                  Upload an image of your official letterhead to automatically extract Company Name, Address, FSSAI License No, Phone, and Email using Gemini 3.6 Flash.
                </p>

                <div className="mt-4 flex flex-col sm:flex-row items-center gap-4">
                  <label className="cursor-pointer bg-brand-600 hover:bg-brand-700 text-white text-xs font-medium px-4 py-2 rounded-lg shadow-sm flex items-center space-x-2 transition">
                    <Upload className="w-4 h-4" />
                    <span>Select Letterhead Image</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageUpload}
                    />
                  </label>

                  {imagePreview && (
                    <div className="flex items-center space-x-3">
                      <img
                        src={imagePreview}
                        alt="Letterhead Preview"
                        className="h-12 w-auto border border-slate-300 rounded object-contain bg-white p-1"
                      />
                      <span className="text-xs text-slate-600 font-medium">Image Loaded</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'rawText' && (
          <div className="mb-6 space-y-3">
            <label className="block text-xs font-medium text-slate-700">
              Paste Raw Company Letterhead Text
            </label>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="e.g. M/s NutraBio Health Sciences Pvt. Ltd., Plot No. 42, Industrial Area, Sector 58, Gurugram - 122001, Haryana, India. Phone: +91 98765 43210. Email: compliance@nutrabio.co.in, FSSAI Lic No: 10021064000123"
              className="w-full text-xs p-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
            <button
              type="button"
              onClick={handleTextOCRSubmit}
              disabled={isLoading || !rawText.trim()}
              className="px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-medium rounded-lg flex items-center space-x-2 transition"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isLoading ? 'Extracting Details...' : 'Extract Letterhead Details with AI'}</span>
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Company / Manufacturer Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={companyInfo.companyName}
              onChange={(e) => handleInputChange('companyName', e.target.value)}
              placeholder="e.g. Apex Healthcare & Nutraceuticals Pvt. Ltd."
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              FSSAI License No. (14 Digits)
            </label>
            <input
              type="text"
              value={companyInfo.fssaiLicenseNo || ''}
              onChange={(e) => handleInputChange('fssaiLicenseNo', e.target.value)}
              placeholder="e.g. 10020011000123"
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500 font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              GSTIN / CIN (Optional)
            </label>
            <input
              type="text"
              value={companyInfo.gstin || ''}
              onChange={(e) => handleInputChange('gstin', e.target.value)}
              placeholder="e.g. 07AAACA123411Z5"
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500 font-mono"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Registered Office / Plant Address <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={companyInfo.address}
              onChange={(e) => handleInputChange('address', e.target.value)}
              placeholder="e.g. Plot No. 128, Phase-II, GIDC Industrial Estate, Ahmedabad - 380015, Gujarat"
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Contact Phone / Mobile
            </label>
            <input
              type="text"
              value={companyInfo.phone}
              onChange={(e) => handleInputChange('phone', e.target.value)}
              placeholder="e.g. +91 98250 12345"
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Official Email
            </label>
            <input
              type="email"
              value={companyInfo.email}
              onChange={(e) => handleInputChange('email', e.target.value)}
              placeholder="e.g. qa@apexnutra.com"
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Company Website (Optional)
            </label>
            <input
              type="text"
              value={companyInfo.website || ''}
              onChange={(e) => handleInputChange('website', e.target.value)}
              placeholder="e.g. www.apexnutra.com"
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Logo Description / Tagline
            </label>
            <input
              type="text"
              value={companyInfo.logoDescription || ''}
              onChange={(e) => handleInputChange('logoDescription', e.target.value)}
              placeholder="e.g. Apex Nutra Logo [ISO 22000 Certified]"
              className="w-full text-xs px-3 py-2 border border-slate-300 rounded-md focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
