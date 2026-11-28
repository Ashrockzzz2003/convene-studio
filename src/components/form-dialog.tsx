import { cn } from "cn";
import {
  createContext,
  type FormEventHandler,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";

interface FormDialogContextValue {
  done: () => void;
  setCloseRequest: (fn: (() => void) | null) => void;
}

const FormDialogContext = createContext<FormDialogContextValue | null>(null);

/**
 * Responsive form dialog: centred on desktop, bottom sheet on phones. Mount the form
 * only while open (`{open && <MyForm />}`) so each open starts fresh. Escape, backdrop
 * and Cancel all route through the form so unsaved edits get a discard prompt.
 */
export function FormDialog({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}) {
  const closeRequest = useRef<(() => void) | null>(null);
  const value = useMemo<FormDialogContextValue>(
    () => ({
      done: () => onOpenChange(false),
      setCloseRequest: (fn) => {
        closeRequest.current = fn;
      },
    }),
    [onOpenChange],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) onOpenChange(true);
        else if (closeRequest.current) closeRequest.current();
        else onOpenChange(false);
      }}
    >
      <FormDialogContext.Provider value={value}>{children}</FormDialogContext.Provider>
    </Dialog>
  );
}

export function useFormDialog() {
  const context = useContext(FormDialogContext);
  if (!context) throw new Error("useFormDialog must be used inside FormDialog");
  return context;
}

interface FormDialogBodyProps {
  title: string;
  description?: ReactNode;
  onSubmit: FormEventHandler<HTMLFormElement>;
  dirty: boolean;
  pending: boolean;
  submitLabel: string;
  pendingLabel: string;
  discardDescription?: string;
  destructive?: boolean;
  wide?: boolean;
  /** When set, the leading footer button steps back instead of closing. */
  onBack?: () => void;
  backLabel?: string;
  submitDisabled?: boolean;
  children: ReactNode;
}

export function FormDialogBody({
  title,
  description,
  onSubmit,
  dirty,
  pending,
  submitLabel,
  pendingLabel,
  discardDescription = "Your changes won't be saved.",
  destructive,
  wide,
  onBack,
  backLabel = "Back",
  submitDisabled,
  children,
}: FormDialogBodyProps) {
  const { done, setCloseRequest } = useFormDialog();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        form.requestSubmit();
      }
    };
    form.addEventListener("keydown", onKeyDown);
    return () => form.removeEventListener("keydown", onKeyDown);
  }, []);

  const requestClose = () => {
    if (pending) return;
    if (dirty) setConfirmDiscard(true);
    else done();
  };

  useEffect(() => {
    setCloseRequest(requestClose);
    return () => setCloseRequest(null);
  });

  return (
    <>
      <DialogContent
        showCloseButton={false}
        className={cn(
          "max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-3xl p-0",
          wide ? "sm:max-w-xl" : "sm:max-w-lg",
          "max-sm:top-auto max-sm:bottom-0 max-sm:max-h-[92dvh] max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none",
        )}
      >
        <DialogHeader className="px-6 pt-6 pb-4">
          <DialogTitle className="font-heading text-xl tracking-tight">{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>

        <form
          ref={formRef}
          id={formId}
          noValidate
          onSubmit={onSubmit}
          aria-busy={pending}
          className="overflow-y-auto overscroll-contain px-6 pt-1 pb-6"
        >
          {children}
        </form>

        <DialogFooter className="m-0 gap-2 border-t bg-muted/40 px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:gap-2">
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-11 rounded-full px-5"
            onClick={onBack ?? requestClose}
            disabled={pending}
          >
            {onBack ? backLabel : "Cancel"}
          </Button>
          <Button
            type="submit"
            form={formId}
            size="lg"
            variant={destructive ? "destructive" : "default"}
            className="h-11 rounded-full px-6"
            disabled={pending || submitDisabled}
          >
            {pending ? <Spinner data-icon="inline-start" /> : null}
            {pending ? pendingLabel : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>

      <AlertDialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard changes?</AlertDialogTitle>
            <AlertDialogDescription>{discardDescription}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={done}>
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Human message for a failed save; 403 gets a permission hint. */
export function saveErrorMessage(error: unknown, forbidden: string, fallback: string) {
  if (!error) return null;
  const failure = (error as { failure?: string }).failure;
  if (failure === "forbidden") return forbidden;
  const serverMessage = (error as { serverMessage?: string }).serverMessage;
  return serverMessage || fallback;
}
