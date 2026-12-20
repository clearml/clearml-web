import { AfterViewInit, Component, Input, ViewChild, inject } from '@angular/core';
import {MAT_DIALOG_DATA, MatDialogRef} from '@angular/material/dialog';
import {ConfirmDialogComponent} from '@common/shared/ui-components/overlay/confirm-dialog/confirm-dialog.component';
import {MatInputModule} from '@angular/material/input';
import {FormsModule} from '@angular/forms';

@Component({
    selector: 'sm-edit-credential-label-dialog',
    templateUrl: './edit-credential-label-dialog.component.html',
    styleUrls: ['./edit-credential-label-dialog.component.scss'],
    imports: [
        ConfirmDialogComponent,
        MatInputModule,
        FormsModule
    ]
})
export class EditCredentialLabelDialogComponent implements AfterViewInit {
  data = inject<{
    label: string;
}>(MAT_DIALOG_DATA);
  dialogRef = inject<MatDialogRef<EditCredentialLabelDialogComponent>>(MatDialogRef);


  @Input() displayX: boolean = true;
  public label: string;

  @ViewChild(ConfirmDialogComponent) confirmDialog: ConfirmDialogComponent;

  constructor() {
    const data = this.data;

    this.label = data.label;
  }

  ngAfterViewInit(): void {
    if (this.confirmDialog) {
      this.confirmDialog.closeDialog = this.closeDialog.bind(this);
    }
  }

  closeDialog(confirm: boolean) {
    this.dialogRef.close(confirm ? this.label : null);
  }
}
