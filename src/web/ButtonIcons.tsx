// Icons in front of button texts (Lucide, ISC licence). Decorative: the button's text carries the meaning.
import { ArrowUp, Check, ChevronsUp, Copy, Download, ExternalLink, FileText, Maximize2, PenLine, RefreshCw, Save, Search, Sparkles, Star, Trash2, Upload, UserRound, type LucideIcon } from 'lucide-react';

function make(Icon: LucideIcon, extra: { fill?: string } = {}) {
  return function ButtonIcon() {
    return <Icon size={16} strokeWidth={2.25} aria-hidden="true" className="btn-icon" {...extra} />;
  };
}

export const SearchIcon = make(Search);
export const StarIcon = make(Star);
export const StarFilledIcon = make(Star, { fill: 'currentColor' });
export const SparklesIcon = make(Sparkles);
export const ApplyIcon = make(PenLine);
export const TemplateIcon = make(FileText);
export const RegenerateIcon = make(RefreshCw);
export const SaveIcon = make(Save);
export const CheckMarkIcon = make(Check);
export const CopyIcon = make(Copy);
export const ExportIcon = make(Upload);
export const ImportIcon = make(Download);
export const ExampleIcon = make(UserRound);
export const RemoveIcon = make(Trash2);
export const ExternalIcon = make(ExternalLink);
export const OpenPageIcon = make(Maximize2);
export const CollapseAllIcon = make(ChevronsUp);
export const BackToTopIcon = make(ArrowUp);
