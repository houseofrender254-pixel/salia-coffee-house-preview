import {mountBlog,starterPosts} from './studio-content.js';
function apply(){mountBlog({posts:starterPosts});}
document.addEventListener('salia:render',()=>queueMicrotask(apply));
window.addEventListener('popstate',()=>queueMicrotask(apply));
apply();
