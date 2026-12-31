
'use client';

import { Logo } from "@/components/icons";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter, DialogClose } from "@/components/ui/dialog";
import { LifeBuoy, Users, Facebook, Twitter, Linkedin, Mail, Printer, Loader2, ExternalLink, ShieldCheck, FileDown } from "lucide-react";
import { LegalDocumentDisplay } from "@/components/legal-document-display";
import { ScrollArea } from "@/components/ui/scroll-area";
import React, { useEffect, useState } from "react";
import { useUser } from "@/firebase";
import { useToast } from "@/hooks/use-toast";
import { CommunitySelector, type CommunitySelection } from "../community-selector";
import { updateUserCommunityAction } from "@/lib/actions/userActions";

const WhatsAppIcon = (props: React.SVGProps<SVGSVGElement>) => (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor" {...props}>
        <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.5-.669-.51-.173-.008-.371-.008-.57-.008-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.626.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
    </svg>
);


export default function Footer() {
    const pathname = usePathname();
    const router = useRouter();
    const isChatPage = pathname === '/chat' || pathname === '/leader/chat' || pathname === '/admin/chat';

    const [pageUrl, setPageUrl] = useState('');
    const [pageTitle, setPageTitle] = useState('');
    const [isClient, setIsClient] = useState(false);
    
    const { user, isUserLoading } = useUser();
    const { toast } = useToast();
    const [isCommunityDialogOpen, setIsCommunityDialogOpen] = useState(false);
    const [communitySelection, setCommunitySelection] = useState<CommunitySelection | null>(null);
    const [isSwitching, setIsSwitching] = useState(false);
    const [isLocationVerified, setIsLocationVerified] = useState(false);

    useEffect(() => {
        setPageUrl(window.location.href);
        setPageTitle(document.title);
        setIsClient(true);
    }, [pathname]);

    const handleShare = (platform: 'facebook' | 'twitter' | 'linkedin' | 'whatsapp') => {
        if (!pageUrl) return;

        const text = `Check out this page from Community Hub: ${pageTitle}`;
        let shareUrl = '';

        switch (platform) {
            case 'facebook':
                shareUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(pageUrl)}`;
                break;
            case 'twitter':
                shareUrl = `https://twitter.com/intent/tweet?url=${encodeURIComponent(pageUrl)}&text=${encodeURIComponent(text)}`;
                break;
            case 'linkedin':
                shareUrl = `https://www.linkedin.com/shareArticle?mini=true&url=${encodeURIComponent(pageUrl)}&title=${encodeURIComponent(pageTitle)}&summary=${encodeURIComponent(text)}`;
                break;
            case 'whatsapp':
                shareUrl = `https://wa.me/?text=${encodeURIComponent(text + ' - ' + pageUrl)}`;
                break;
        }

        window.open(shareUrl, '_blank', 'noopener,noreferrer');
    };
    
    const handleCommunitySwitch = async () => {
        if (!communitySelection?.community || communitySelection.community === 'other' || !user) {
            toast({ title: 'No Community Selected', description: 'Please select a community to switch to.', variant: 'destructive' });
            return;
        }

        const targetCommId = communitySelection.community;
        setIsSwitching(true);
        if (typeof window !== 'undefined') {
            sessionStorage.setItem('visitedCommunityId', targetCommId);
            window.dispatchEvent(new Event('community-change'));
        }
        await updateUserCommunityAction({ userId: user.uid, communityId: targetCommId }).catch(console.error);
        setIsSwitching(false);
        setIsCommunityDialogOpen(false);
        toast({ title: 'Community Switched!', description: `Opening hub for selected community.` });
        window.location.href = `/home?community=${targetCommId}`;
    };

    const isPublicLoginPreview = isClient && pathname === '/about' && (
        (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('source') === 'login') || 
        (!user && !isUserLoading)
    );
    if (isPublicLoginPreview) {
        return (
            <footer className="border-t bg-card py-8 mt-12">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
                    <div className="flex items-center gap-2">
                        <Logo className="h-5 w-5 text-primary" />
                        <span>&copy; {new Date().getFullYear()} Community Hub. All rights reserved.</span>
                    </div>
                    <div className="flex items-center gap-6">
                        <Link href="/why-not" className="hover:text-primary transition-colors font-medium">Podcast &amp; Q&amp;A</Link>
                        <Link href="/contact" className="hover:text-primary transition-colors font-medium">Contact Us</Link>
                        <Link href="/" className="hover:text-primary transition-colors font-medium">
                            Sign In
                        </Link>
                        <Link href="/signup/account-type" className="hover:text-primary transition-colors font-medium">
                            Create Account
                        </Link>
                    </div>
                </div>
            </footer>
        );
    }

    const footerContent = (
        <div className="container mx-auto px-4 md:px-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 text-center md:text-left">
                <div className="col-span-1 lg:col-span-2 flex flex-col items-center md:items-start">
                <Link href="/" className="flex items-center space-x-2 mb-4">
                    <Users className="h-8 w-8 text-primary" />
                    <div>
                        <span className="font-bold text-xl block leading-none">Community Hub</span>
                        <span className="text-xs text-muted-foreground block leading-none">Home Page</span>
                    </div>
                </Link>
                <p className="text-sm text-muted-foreground">Connecting local communities, one hub at a time.</p>
                <div className="flex items-center gap-2 mt-4">
                    <Button variant="ghost" size="icon" onClick={() => handleShare('facebook')} aria-label="Facebook">
                        <Facebook className="h-5 w-5" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleShare('twitter')} aria-label="X">
                        <Twitter className="h-5 w-5" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleShare('linkedin')} aria-label="LinkedIn">
                        <Linkedin className="h-5 w-5" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleShare('whatsapp')} aria-label="WhatsApp">
                        <WhatsAppIcon className="h-5 w-5" />
                    </Button>
                    <Button variant="ghost" size="icon" asChild>
                        <a href={`mailto:?subject=Check%20out%20Community%20Hub&body=I%20found%20this%20page%20and%20thought%20you%20might%20be%20interested:%20${pageUrl}`} aria-label="Email">
                            <Mail className="h-5 w-5" />
                        </a>
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => window.print()} aria-label="Print Page">
                        <Printer className="h-5 w-5" />
                    </Button>
                </div>
                </div>
                
                <div>
                <h4 className="font-semibold mb-4">Community</h4>
                <nav className="flex flex-col space-y-2 items-center md:items-start">
                    {isClient ? (
                        <Dialog open={isCommunityDialogOpen} onOpenChange={setIsCommunityDialogOpen}>
                            <DialogTrigger asChild>
                                <button className="text-sm hover:underline text-muted-foreground">Find a Community</button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-lg">
                                <DialogHeader>
                                    <DialogTitle>Visit Another Community</DialogTitle>
                                    <DialogDescription>Select a new community to view its content.</DialogDescription>
                                </DialogHeader>
                                <div className="py-4">
                                    <CommunitySelector 
                                        selection={communitySelection} 
                                        onSelectionChange={setCommunitySelection} 
                                        isLocationVerified={isLocationVerified} 
                                        onVerificationChange={setIsLocationVerified} 
                                        allowCreation={false}
                                    />
                                </div>
                                <DialogFooter>
                                    <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
                                    <Button onClick={handleCommunitySwitch} disabled={isSwitching || !communitySelection?.community || communitySelection.community === 'other'}>
                                        {isSwitching && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                        Visit Community
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    ) : (
                        <span className="text-sm text-muted-foreground">Find a Community</span>
                    )}
                    <Link href="/events" className="text-sm hover:underline text-muted-foreground">Events</Link>
                    <Link href="/public-directory" className="text-sm hover:underline text-muted-foreground flex items-center gap-1">Public Directory <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold px-1 rounded">No Login</span></Link>
                    <Link href="/directory" className="text-sm hover:underline text-muted-foreground">Local Businesses</Link>
                    <Link href="/whatson" className="text-sm hover:underline text-muted-foreground">What's On</Link>
                </nav>
                </div>

                <div>
                <h4 className="font-semibold mb-4">Company</h4>
                <nav className="flex flex-col space-y-2 items-center md:items-start">
                    <Link href="/about" className="text-sm hover:underline text-muted-foreground">About Us</Link>
                    <Link href="/why-not" className="text-sm hover:underline text-muted-foreground flex items-center gap-1">Podcast &amp; Q&amp;A <span className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold px-1 rounded">No Login</span></Link>
                    <Link href="/careers" className="text-sm hover:underline text-muted-foreground">Careers</Link>
                    <Link href="/get-the-app" className="text-sm hover:underline text-muted-foreground">Get the App</Link>
                    {isClient ? (
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="text-sm hover:underline text-muted-foreground text-center md:text-left">Contact Us</button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-md">
                                <DialogHeader className="items-center text-center">
                                    <div className="p-3 bg-primary/10 rounded-full inline-block mb-4">
                                        <LifeBuoy className="h-10 w-10 text-primary" />
                                    </div>
                                    <DialogTitle className="text-2xl">Contact Us</DialogTitle>
                                    <DialogDescription className="text-base text-muted-foreground !mt-4">
                                        The best way to get in touch is by using the tools available on the platform.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="py-4 text-center text-muted-foreground">
                                    <p>Our Contact &amp; Governance Form works with any personal or organisation email address (Outlook, Gmail, Yahoo, etc.) — no login required.</p>
                                    <div className="flex flex-col gap-2 pt-3">
                                        <Button asChild className="w-full font-bold"><Link href="/contact">Open Contact &amp; Support Form</Link></Button>
                                        <Button asChild variant="outline" className="w-full font-semibold"><Link href="/contact?type=leadership_claim">Submit Community Leadership / Council Claim</Link></Button>
                                        {user && (<Button asChild variant="ghost" size="sm" className="w-full text-xs"><Link href="/report-issue">Or use In-App Issue Reporter</Link></Button>)}
                                    </div>
                                </div>
                            </DialogContent>
                        </Dialog>
                    ) : (
                        <span className="text-sm text-muted-foreground text-center md:text-left">Contact Us</span>
                    )}
                </nav>
                </div>

                <div className="flex flex-col items-center md:items-start">
                <h4 className="font-semibold mb-4">Legal</h4>
                <nav className="flex flex-col space-y-2 items-center md:items-start">
                     {isClient ? (
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="text-sm hover:underline text-muted-foreground">Guidelines</button>
                            </DialogTrigger>
                            <DialogContent className="max-w-2xl grid grid-rows-[auto,1fr,auto] p-0 max-h-[85vh]">
                                <DialogHeader className="p-6 pb-2 border-b">
                                    <DialogTitle>Platform Guidelines</DialogTitle>
                                </DialogHeader>
                                <ScrollArea className="h-full">
                                    <div className="p-6">
                                        <LegalDocumentDisplay documentId="sTVGwGp2rooSSQjgKj8O" />
                                    </div>
                                </ScrollArea>
                                <DialogFooter className="p-6 pt-4 border-t">
                                    <DialogClose asChild>
                                        <Button type="button">Close</Button>
                                    </DialogClose>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    ) : (
                        <span className="text-sm text-muted-foreground">Guidelines</span>
                    )}
                    {isClient ? (
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="text-sm hover:underline text-muted-foreground">Privacy Policy</button>
                            </DialogTrigger>
                            <DialogContent className="max-w-2xl grid grid-rows-[auto,1fr,auto] p-0 max-h-[85vh]">
                                <DialogHeader className="p-6 pb-2 border-b">
                                    <DialogTitle>Privacy Policy</DialogTitle>
                                </DialogHeader>
                                <ScrollArea className="h-full">
                                    <div className="p-6">
                                        <LegalDocumentDisplay documentId="dU2bv8ImneCZsDbXzwYl" />
                                    </div>
                                </ScrollArea>
                                <DialogFooter className="p-6 pt-4 border-t">
                                    <DialogClose asChild>
                                        <Button type="button">Close</Button>
                                    </DialogClose>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    ) : (
                        <span className="text-sm text-muted-foreground">Privacy Policy</span>
                    )}
                    {isClient ? (
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="text-sm hover:underline text-muted-foreground">Cookie Policy</button>
                            </DialogTrigger>
                            <DialogContent className="max-w-2xl grid grid-rows-[auto,1fr,auto] p-0 max-h-[85vh]">
                                <DialogHeader className="p-6 pb-2 border-b">
                                    <DialogTitle>Cookie Policy</DialogTitle>
                                </DialogHeader>
                                <ScrollArea className="h-full">
                                    <div className="p-6">
                                        <LegalDocumentDisplay documentId="gl69YQPK3JJ0RNXWhQUg" />
                                    </div>
                                </ScrollArea>
                                <DialogFooter className="p-6 pt-4 border-t">
                                    <DialogClose asChild>
                                        <Button type="button">Close</Button>
                                    </DialogClose>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    ) : (
                        <span className="text-sm text-muted-foreground">Cookie Policy</span>
                    )}
                    {isClient ? (
                        <Dialog>
                            <DialogTrigger asChild>
                                <button className="text-sm hover:underline text-muted-foreground text-left flex items-center gap-1">
                                    <span>ISO 22301 Emergency Brief</span>
                                </button>
                            </DialogTrigger>
                            <DialogContent className="max-w-3xl grid grid-rows-[auto,1fr,auto] p-0 max-h-[85vh]">
                                <DialogHeader className="p-6 pb-2 border-b flex flex-row items-center justify-between">
                                    <div>
                                        <DialogTitle className="text-lg font-bold flex items-center gap-2">
                                            <ShieldCheck className="h-5 w-5 text-sky-500" />
                                            ISO 22301 Graceful Degradation &amp; Auditor Brief
                                        </DialogTitle>
                                        <DialogDescription className="text-xs text-muted-foreground mt-1">
                                            Operational Continuity &amp; Offline Contingency Architecture (Doc Ref: O9VcW8oF4GxbSLzuiQSI)
                                        </DialogDescription>
                                    </div>
                                    <Link href="/legal/iso-22301" target="_blank" className="text-xs text-primary hover:underline font-semibold flex items-center gap-1 shrink-0">
                                        <span>Full Page</span>
                                        <ExternalLink className="h-3 w-3" />
                                    </Link>
                                </DialogHeader>
                                <ScrollArea className="h-full">
                                    <div className="p-6">
                                        <LegalDocumentDisplay documentId="O9VcW8oF4GxbSLzuiQSI" />
                                    </div>
                                </ScrollArea>
                                <DialogFooter className="p-6 pt-4 border-t flex flex-col sm:flex-row items-center justify-between gap-3 w-full">
                                    <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                                        <Button
                                            variant="default"
                                            size="sm"
                                            className="text-xs gap-1.5 font-bold bg-sky-600 hover:bg-sky-500 text-white cursor-pointer"
                                            onClick={() => {
                                                window.location.href = '/legal/iso-22301';
                                            }}
                                        >
                                            <ExternalLink className="h-3.5 w-3.5" />
                                            Open Full Page &amp; Export
                                        </Button>
                                        <a href="/documents/iso-22301-auditor-brief.pdf" download="ISO-22301-Auditor-Brief.pdf">
                                            <Button variant="outline" size="sm" className="text-xs gap-1.5 font-semibold">
                                                <FileDown className="h-3.5 w-3.5 text-emerald-600" />
                                                Download PDF
                                            </Button>
                                        </a>
                                    </div>
                                    <DialogClose asChild>
                                        <Button type="button" size="sm" variant="ghost">Close</Button>
                                    </DialogClose>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    ) : (
                        <Link href="/legal/iso-22301" className="text-sm text-muted-foreground hover:underline">
                            ISO 22301 Emergency Brief
                        </Link>
                    )}
                </nav>
                </div>
            </div>
            <div className="mt-8 pt-8 border-t border-border flex flex-col md:flex-row justify-between items-center text-sm text-muted-foreground">
                <p className="order-2 md:order-1 mt-4 md:mt-0">&copy; {isClient ? new Date().getFullYear() : ''} Community Hub. All rights reserved.</p>
                 <div className="order-1 md:order-2 flex flex-col sm:flex-row items-center gap-x-4 gap-y-2">
                    <Link href="/police-liaison/apply" className="font-semibold text-primary hover:underline">Police Liaison Application</Link>
                    <Link href="/broadcast-access" className="font-semibold text-destructive hover:underline">National Emergency Broadcast Access</Link>
                </div>
            </div>
        </div>
    );

    if (isChatPage) {
        return (
            <footer className={cn("bg-secondary text-secondary-foreground border-t")}>
                <Accordion type="single" collapsible className="w-full">
                    <AccordionItem value="footer" className="border-b-0">
                        <AccordionTrigger className="container mx-auto px-4 md:px-6 py-4 font-semibold text-sm hover:no-underline">
                            View Footer Links & Information
                        </AccordionTrigger>
                        <AccordionContent className="py-12 md:py-16 bg-background/50">
                            {footerContent}
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </footer>
        );
    }
    
    return (
        <footer className="bg-secondary text-secondary-foreground py-12 md:py-16 border-t">
            {footerContent}
        </footer>
    )
}
