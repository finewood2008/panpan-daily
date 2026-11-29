(() => {
    const byId=id=>document.getElementById(id);
    const story=byId('comic');
    if(!story){
        const edition=byId('note-edition');
        if(edition&&Date.now()<Zaima.noteAt) edition.textContent='次日手记 · 预览';
        return;
    }
    const views=['comic','replay'];
    const video=document.querySelector('video');
    let view;
    function show(){
        const params=new URLSearchParams(location.search);
        const target=params.get('view');
        const next=views.includes(target)?target:'comic';
        if(view==='replay'&&next!=='replay') video.pause();
        view=next;
        for(const name of views) byId(name).hidden=name!==view;
        for(const tab of document.querySelectorAll('.tabs [data-view]')){
            if(tab.dataset.view===view) tab.setAttribute('aria-current','page');
            else tab.removeAttribute('aria-current');
        }
        if(view==='replay'&&!video.getAttribute('src')) video.src=video.dataset.src;
    }
    document.addEventListener('click',event=>{
        const link=event.target.closest('a[data-view]');
        if(!link||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||event.button!==0) return;
        event.preventDefault();
        history.pushState(null,'',link.href);
        show();
        window.scrollTo(0,0);
        document.querySelector('.tabs [aria-current]')?.focus({preventScroll:true});
    });
    window.addEventListener('popstate',show);
    video.addEventListener('error',()=>{
        video.hidden=true;
        document.querySelector('.media-fallback').hidden=false;
    });
    document.addEventListener('visibilitychange',()=>{
        if(document.hidden) video.pause();
    });
    show();
})();
