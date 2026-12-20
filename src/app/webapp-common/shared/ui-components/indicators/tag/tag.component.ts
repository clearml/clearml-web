import {Component, input} from '@angular/core';

@Component({
  selector   : 'sm-tag',
  templateUrl: './tag.component.html',
  styleUrls  : ['./tag.component.scss'],
  imports: []
})
export class TagComponent {
  label = input<string>();
  className = input<string>();
}
