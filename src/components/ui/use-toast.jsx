import {toast as notify} from 'sonner';
export function toast({title,description,variant}){const id=variant==='destructive'?notify.error(title,{description}):notify(title,{description});return {id,dismiss:()=>notify.dismiss(id)};}
export function useToast(){return {toast,dismiss:id=>notify.dismiss(id)};}