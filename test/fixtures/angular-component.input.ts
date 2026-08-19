import {ChangeDetectionStrategy, Component, ElementRef, inject, OnInit, Renderer2, ViewEncapsulation} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {RouterLink} from '@angular/router';
import {BbCollectionsData, BbCollectionsEmpty, BbCollectionsError, BbCollectionsInitial, BbCollectionsPager, BbCollectionsViewer, Collection, LocalCollectionProvider} from '@bravobit/bb-foundation/collections';
import {BbDialogActions, BbDialogConfig, BbDialogHeader, BbDialogModal, BbDialogRef} from '@bravobit/bb-foundation/dialog';
import {BbAvatar, BbButton, BbFormControl, BbFormSubmit, BbIcon, BbInput} from '@bravobit/bb-foundation/elements';
