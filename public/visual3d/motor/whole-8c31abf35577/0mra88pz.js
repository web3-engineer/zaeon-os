import{ye,Pe,At,rt,N,B,L,F,Oe,t,l,C,m,D,jt,Je,es}from"./8r13e0c8.js";import{B0,D0,z0,Ut,V0,St,Se,H0}from"./ez11nte5.js";import{S,a}from"./khvmd1rh.js";import"./kptxb5td.js";import"./knjpk3qt.js";import"./s7sdq5fn.js";var l_=()=>"a browser has no way to it";var S_=async()=>{return};var g_=(h)=>Object.fromEntries(`${h}`.split("//// ").slice(1).map((j)=>[j.slice(0,j.indexOf(`
`)),j.slice(j.indexOf(`
`))]));var s_=(h)=>{throw Error(`rays can't draw ${h}: leave it out, or make the film without \`rays\``)},o_=12,z_=8;function p_(h,j){let Y=h.length/6,y=Uint32Array.from({length:Y},(k,v)=>v),V=new Float32Array(Math.max(1,2*Y)*8),U=new Uint32Array(V.buffer),u=[0,0,Y,0],H=1,G=[1000000000000000000000000000000,1000000000000000000000000000000,1000000000000000000000000000000,-1000000000000000000000000000000,-1000000000000000000000000000000,-1000000000000000000000000000000],q=(k,v,p)=>{for(let g=0;g<3;g++){if(v[p+g]<k[g])k[g]=v[p+g];if(v[p+g+3]>k[g+3])k[g+3]=v[p+g+3]}},P=([k,v,p,g,O,i])=>g<k?0:(g-k)*(O-v)+(O-v)*(i-p)+(i-p)*(g-k),A=(k,v)=>h[y[k]*6+v]+h[y[k]*6+3+v];while(u.length){let k=u.pop(),v=u.pop(),p=u.pop(),g=u.pop()*8,O=[...G],i=[...G];for(let c=p;c<v;c++){q(O,h,y[c]*6);for(let d=0;d<3;d++){let M=A(c,d);if(M<i[d])i[d]=M;if(M>i[d+3])i[d+3]=M}}if(V.set(O.slice(0,3),g),V.set(O.slice(3),g+4),v-p<=j){U[g+3]=p,U[g+7]=v-p;continue}let z=1/0,E=0,X=(c)=>0;for(let c=0;c<3&&k<z_;c++){let d=i[c+3]-i[c];if(!(d>0))continue;let M=(x)=>Math.min(o_-1,Math.floor((A(x,c)-i[c])/d*o_)),I=Array(o_).fill(0),Q=I.map(()=>[...G]);for(let x=p;x<v;x++){let R=M(x);I[R]++,q(Q[R],h,y[x]*6)}let r_=[...G],a_=[];for(let x=o_-1,R=0;x>0;x--)q(r_,Q[x],0),a_[x]=(R+=I[x])*P(r_);let Z=[...G];for(let x=1,R=0;x<o_;x++){q(Z,Q[x-1],0);let K=(R+=I[x-1])*P(Z)+a_[x];if(K<z)z=K,E=p+R,X=(t_)=>M(t_)<x?0:1}}if(z<1/0)for(let c=p,d=v-1;c<=d;)if(X(c)){let M=y[c];y[c]=y[d],y[d--]=M}else c++;else{let c=[0,1,2].map((I)=>i[I+3]-i[I]),d=c.indexOf(Math.max(...c));E=p+v>>1;let M=(I)=>h[I*6+d]+h[I*6+3+d];y.subarray(p,v).sort((I,Q)=>M(I)-M(Q))}U[g+3]=H,u.push(H,p,E,k+1,H+1,E,v,k+1),H+=2}return{boxes:V.subarray(0,H*8),order:y}}var n_=new t;function E_(h,j,Y){let y=h.geometry,{position:V,uv:U}=y.attributes,u=V.count,H=new Float32Array(u*8),G=h.isSkinnedMesh||h.morphTargetInfluences?.length,q=y.attributes.normal,P=y.index,A=Math.floor((P?.count??u)/3),k=Uint32Array.from({length:A*3},(i,z)=>P?P.getX(z):z);for(let i=0;i<u;i++){if(G)h.getVertexPosition(i,n_);else n_.fromBufferAttribute(V,i);H.set([n_.x,n_.y,n_.z,U?U.getX(i):0],i*8)}if(G||!q){let i=new m;if(i.setAttribute("position",new C(Float32Array.from({length:u*3},(z,E)=>H[Math.floor(E/3)*8+E%3]),3)),P)i.setIndex(P);i.computeVertexNormals(),q=i.attributes.normal}for(let i=0;i<u;i++)H.set([q.getX(i),q.getY(i),q.getZ(i),U?U.getY(i):0],i*8+4);let v=new Uint32Array(A);for(let{start:i,count:z,materialIndex:E}of Array.isArray(h.material)?y.groups:[])v.fill(E??0,Math.floor(i/3),Math.floor((i+z)/3));let{boxes:p,order:g}=Y?p_((()=>{let i=new Float32Array(A*6);for(let z=0;z<A;z++)for(let E=0;E<3;E++){let[X,c,d]=[0,1,2].map((M)=>H[k[z*3+M]*8+E]);i[z*6+E]=Math.min(X,c,d),i[z*6+3+E]=Math.max(X,c,d)}return i})(),3):{boxes:new Float32Array(0),order:Uint32Array.from({length:A},(i,z)=>z)},O=new Uint32Array(A*4);return g.forEach((i,z)=>{O.set([k[i*3],k[i*3+1],k[i*3+2],v[i]],z*4)}),{is:j,points:H,triangles:O,boxes:p}}var c_=28,h_=20,j_=20;function d_(h){let j=new Map,Y="",y="",V=new Map,U=new Map,u=new Float32Array(0);return(H)=>{let G=[],q=[];H.traverseVisible((_)=>{if(_.isLight)q.push(_);else if(_.isSprite||_.isLine||_.isPoints)s_(`<${_.type}>`);else if(_.isMesh&&!_.userData.surface&&!_.userData.rays)G.push(_)});let P=new Map,A=[],k=new Map,v=new Map,p=[],g=(_,f=!1)=>{if(!_)return-1;let{data:n}=_.image??{};if(!n||!(n instanceof Uint8Array||n instanceof Uint8ClampedArray))s_("a picture that isn't a file's");let e=`${_.uuid} ${_.version} ${f}`;if(!v.has(e))v.set(e,{t:_,plain:f});return[...v.keys()].indexOf(e)},O=(_)=>{for(let w in _)if(/Node$/.test(w)&&w!=="outputNode"&&_[w]?.isNode)s_("footage on something in 3D, or a material with a shader of its own");if(!_.isMeshStandardMaterial&&!_.isMeshBasicMaterial&&!_.isMeshLambertMaterial)s_(`<${_.type}>: meshStandardMaterial and meshPhysicalMaterial are what light is for`);let f=_.isMeshBasicMaterial,n=_.transparent||_.alphaTest>0,e=_.transmission??0,o=_.emissive?.clone().multiplyScalar(_.emissiveIntensity??1)??{r:0,g:0,b:0},s=_.attenuationDistance??1/0,r=["r","g","b"].map((w)=>Number.isFinite(s)?-Math.log(Math.max(_.attenuationColor[w],0.0001))/s:0),b=[g(_.map,!n),g(_.roughnessMap??_.metalnessMap),g(_.normalMap),g(_.emissiveMap)];return A.push(_.color.r,_.color.g,_.color.b,f?1:_.roughness??1,_.metalness??0,e,_.ior??1.5,n?_.opacity:1,o.r,o.g,o.b,f?1:0,...r,_.side===ye?1:0,...b),n||e>0},i=new l;for(let _ of G){let f=_.geometry,n=f.attributes.position;if(!n||!(f.index?.count??n.count))continue;let e=_.isSkinnedMesh||_.morphTargetInfluences?.length,o=`${f.uuid} ${n.version} ${n.data?.version} ${f.index?.version} ${Array.isArray(_.material)&&f.groups.length}${e?` ${_.uuid} ${_.skeleton?.boneMatrices?.join()??""} ${_.morphTargetInfluences??""}`:""}`;if(e)_.skeleton?.update();if(!P.has(o))P.set(o,j.get(o)??E_(_,o,h));if(!k.has(_.material))k.set(_.material,{first:A.length/h_,lets:[_.material].flat().map(O).some(Boolean)});let{first:s,lets:r}=k.get(_.material);if(_.isInstancedMesh){if(_.instanceColor)s_("instances that each have a colour of their own");for(let b=0;b<_.count;b++)_.getMatrixAt(b,i),p.push({at:i.clone().premultiply(_.matrixWorld),shape:o,stuff:s,name:`${_.uuid} ${b}`,lets:r})}else p.push({at:_.matrixWorld,shape:o,stuff:s,name:_.uuid,lets:r})}j=P;let z=p.length,E=h?Math.max(2*z,1):0,X=`${[...P.keys()].join(`
`)}
${E}`,c,d;if(X!==Y){Y=X,U.clear();let _=[...P.values()],f=(r)=>_.reduce((b,w)=>b+r(w),0);c=new Float32Array(f((r)=>r.points.length)||8),d=new Uint32Array(f((r)=>r.triangles.length)||4),u=new Float32Array(E*8+f((r)=>r.boxes.length));let n=new Uint32Array(u.buffer),e=0,o=0,s=E*8;_.forEach((r,b)=>{U.set(r.is,[o/4,s/8,b]),c.set(r.points,e);for(let w=0;w<r.triangles.length;w++)d[o+w]=r.triangles[w]+(w%4===3?0:e/8);u.set(r.boxes,s);for(let w=s;w<s+r.boxes.length;w+=8)n[w+3]+=n[w+7]?o/4:s/8;e+=r.points.length,o+=r.triangles.length,s+=r.boxes.length})}let M=new Float32Array(Math.max(z,1)*c_),I=new Uint32Array(M.buffer),Q=new Map,r_=new Float32Array(z*6);if(p.forEach(({at:_,shape:f,stuff:n,name:e,lets:o},s)=>{let r=_.elements,b=[r[0],r[4],r[8],r[12],r[1],r[5],r[9],r[13],r[2],r[6],r[10],r[14]],[w,f_,__]=U.get(f);if(M.set(b,s*c_),M.set(V.get(e)??b,s*c_+12),I.set([w,f_,n,o?__+2147483648:__],s*c_+24),Q.set(e,b),h)for(let J=0;J<3;J++){let W=b[J*4+3],e_=W;for(let T=0;T<3;T++){let i_=b[J*4+T]*u[f_*8+T],v_=b[J*4+T]*u[f_*8+4+T];W+=Math.min(i_,v_),e_+=Math.max(i_,v_)}r_[s*6+J]=W,r_[s*6+3+J]=e_}}),V=Q,h&&z){let{boxes:_,order:f}=p_(r_,1),n=new Uint32Array(_.buffer);for(let e=0;e<_.length;e+=8)if(n[e+7])n[e+3]=f[n[e+3]];u.set(_)}else if(h)u.set([1000000000000000000000000000000,1000000000000000000000000000000,1000000000000000000000000000000,0,-1000000000000000000000000000000,-1000000000000000000000000000000,-1000000000000000000000000000000,0]);let a_=[0,0,0],Z=[0,0,0],x=[0,1,0],R=[];for(let _ of q){let f=[_.color.r,_.color.g,_.color.b].map((o)=>o*_.intensity),n=n_.setFromMatrixPosition(_.matrixWorld).toArray(),e=_.target?new t().setFromMatrixPosition(_.target.matrixWorld).sub(n_).normalize().toArray():[0,-1,0];if(_.isAmbientLight||_.isHemisphereLight){let o=_.isHemisphereLight?[_.groundColor.r,_.groundColor.g,_.groundColor.b].map((s)=>s*_.intensity):f;for(let s=0;s<3;s++)a_[s]+=f[s]/Math.PI,Z[s]+=o[s]/Math.PI;if(_.isHemisphereLight)x.splice(0,3,...n_.normalize().toArray())}else if(_.isRectAreaLight){let o=new t().setFromMatrixColumn(_.matrixWorld,0).multiplyScalar(_.width/2),s=new t().setFromMatrixColumn(_.matrixWorld,1).multiplyScalar(_.height/2),r=new t().setFromMatrixColumn(_.matrixWorld,2).normalize().negate(),b=4*o.length()*s.length();R.push([...n,0,...o.toArray(),b,...s.toArray(),0,...r.toArray(),0,...f,b])}else if(_.isDirectionalLight)R.push([...n,2,0,0,0,0.02,0,0,0,0,...e,0,...f,1]);else if(_.isPointLight||_.isSpotLight)R.push([...n,_.isSpotLight?3:1,_.decay,_.distance,0,0,_.isSpotLight?Math.cos(_.angle):0,_.isSpotLight?Math.cos(_.angle*(1-_.penumbra))+0.0001:0,0,0,...e,0,...f,1]);else s_(`<${_.type}>`)}let K=[...v.keys()].join(),t_;if(K!==y||!K){y=K;let _=v.size*8,f=new Uint32Array([...v.values()].reduce((e,{t:{image:o}})=>e+o.width*o.height,_)||1),n=new Float32Array(f.buffer);[...v.values()].forEach(({t:e,plain:o},s)=>{let{width:r,height:b,data:w}=e.image,f_=new Uint32Array(new Uint8Array(w).buffer);f.set(f_.subarray(0,r*b),_),f.set([_,r,b,(e.colorSpace===Oe?1:0)|(e.wrapS===N?2:0)|(o?4:0)|(e.magFilter===B?8:0)],s*8);let{x:__,y:J}=e.repeat,W=e.offset;n.set(e.flipY?[__,-J,W.x,1-W.y]:[__,J,W.x,W.y],s*8+4),_+=r*b}),t_=f}return{points:c,triangles:d,shapes:Uint32Array.from([...P.values()].flatMap((_)=>[U.get(_.is)[0],_.triangles.length/4])),boxes:u,things:M,stuffs:Float32Array.from(A.length?A:Array(h_).fill(0)),lamps:Float32Array.from(R.length?R.flat():Array(j_).fill(0)),pictures:t_,sky:a_,ground:Z,up:x,lets:p.some((_)=>_.lets)}}}var x_=`//// trace
struct Eye_std140_0
{
    @align(16) x_0 : vec4<f32>,
    @align(16) y_0 : vec4<f32>,
    @align(16) z_0 : vec4<f32>,
    @align(16) p_0 : vec4<f32>,
};

struct Job_std140_0
{
    @align(16) now_0 : Eye_std140_0,
    @align(16) was_0 : Eye_std140_0,
    @align(16) sky_0 : vec4<f32>,
    @align(16) ground_0 : vec4<f32>,
    @align(16) up_0 : vec4<f32>,
    @align(16) w_0 : u32,
    @align(4) h_0 : u32,
    @align(8) paths_0 : u32,
    @align(4) seed_0 : u32,
    @align(16) lamps_0 : u32,
    @align(4) bounces_0 : u32,
    @align(8) step_0 : u32,
    @align(4) first_0 : u32,
};

@binding(0) @group(0) var<uniform> job_0 : Job_std140_0;
@binding(1) @group(0) var<storage, read> boxes_0 : array<vec4<f32>>;

struct Thing_std430_0
{
    @align(16) r_0 : array<vec4<f32>, i32(3)>,
    @align(16) was_1 : array<vec4<f32>, i32(3)>,
    @align(16) of_0 : vec4<u32>,
};

@binding(4) @group(0) var<storage, read> things_0 : array<Thing_std430_0>;

@binding(3) @group(0) var<storage, read> triangles_0 : array<vec4<u32>>;

struct Point_std430_0
{
    @align(16) p_1 : vec4<f32>,
    @align(16) n_0 : vec4<f32>,
};

@binding(2) @group(0) var<storage, read> points_0 : array<Point_std430_0>;

struct Lamp_std430_0
{
    @align(16) at_0 : vec4<f32>,
    @align(16) x_1 : vec4<f32>,
    @align(16) y_1 : vec4<f32>,
    @align(16) to_0 : vec4<f32>,
    @align(16) gives_0 : vec4<f32>,
};

@binding(6) @group(0) var<storage, read> lamps_1 : array<Lamp_std430_0>;

struct Stuff_std430_0
{
    @align(16) ink_0 : vec4<f32>,
    @align(16) kind_0 : vec4<f32>,
    @align(16) glow_0 : vec4<f32>,
    @align(16) takes_0 : vec4<f32>,
    @align(16) maps_0 : vec4<f32>,
};

@binding(5) @group(0) var<storage, read> stuffs_0 : array<Stuff_std430_0>;

@binding(7) @group(0) var<storage, read> pictures_0 : array<u32>;

struct Dot_std430_0
{
    @align(8) light_0 : vec2<u32>,
    @align(8) facing_0 : u32,
    @align(4) far_0 : f32,
    @align(8) moved_0 : u32,
    @align(4) thing_0 : u32,
    @align(8) ink_1 : u32,
    @align(4) luck_0 : f32,
};

@binding(8) @group(0) var<storage, read_write> dots_0 : array<Dot_std430_0>;

fn isnan_0( x_2 : vec3<f32>) -> vec3<bool>
{
    return ((((bitcast<vec3<u32>>((x_2))) & (vec3<u32>(u32(2147483647))))) > vec3<u32>(u32(2139095040)));
}

fn isinf_0( x_3 : vec3<f32>) -> vec3<bool>
{
    return (((bitcast<vec3<u32>>((x_3))) & (vec3<u32>(u32(2147483647))))) == vec3<u32>(u32(2139095040));
}

fn f32tof16_0( value_0 : vec2<f32>) -> vec2<u32>
{
    var result_0 : vec2<u32>;
    result_0[i32(0)] = (pack2x16float(vec2f((value_0[i32(0)]),0.0)));
    result_0[i32(1)] = (pack2x16float(vec2f((value_0[i32(1)]),0.0)));
    return result_0;
}

fn f32tof16_1( value_1 : vec4<f32>) -> vec4<u32>
{
    var result_1 : vec4<u32>;
    result_1[i32(0)] = (pack2x16float(vec2f((value_1[i32(0)]),0.0)));
    result_1[i32(1)] = (pack2x16float(vec2f((value_1[i32(1)]),0.0)));
    result_1[i32(2)] = (pack2x16float(vec2f((value_1[i32(2)]),0.0)));
    result_1[i32(3)] = (pack2x16float(vec2f((value_1[i32(3)]),0.0)));
    return result_1;
}

fn isfinite_0( x_4 : vec3<f32>) -> vec3<bool>
{
    return !select(isnan_0(x_4), vec3<bool>(true), isinf_0(x_4));
}

fn pcg_0( v_0 : u32) -> u32
{
    var s_0 : u32 = v_0 * u32(747796405) + u32(2891336453);
    var w_1 : u32 = ((((s_0 >> ((((s_0 >> (u32(28)))) + u32(4))))) ^ (s_0))) * u32(277803737);
    return (((w_1 >> (u32(22)))) ^ (w_1));
}

var<private> dice_0 : u32;

struct Seen_0
{
     light_1 : vec3<f32>,
     ink_2 : vec3<f32>,
     n_1 : vec3<f32>,
     far_1 : f32,
     thing_1 : u32,
     moved_1 : vec2<f32>,
     straight_0 : bool,
};

fn Seen_x24init_0( light_2 : vec3<f32>,  ink_3 : vec3<f32>,  n_2 : vec3<f32>,  far_2 : f32,  thing_2 : u32,  moved_2 : vec2<f32>,  straight_1 : bool) -> Seen_0
{
    var _S1 : Seen_0;
    _S1.light_1 = light_2;
    _S1.ink_2 = ink_3;
    _S1.n_1 = n_2;
    _S1.far_1 = far_2;
    _S1.thing_1 = thing_2;
    _S1.moved_1 = moved_2;
    _S1.straight_0 = straight_1;
    return _S1;
}

fn chance_0() -> f32
{
    var _S2 : u32 = pcg_0(dice_0);
    dice_0 = _S2;
    return f32((_S2 >> (u32(8)))) / 1.6777216e+07f;
}

var<workgroup> sums_0 : array<vec4<f32>, i32(64)>;

struct From_0
{
     p_2 : vec3<f32>,
     n_3 : vec3<f32>,
     whole_0 : f32,
     was_2 : f32,
};

fn From_x24init_0( p_3 : vec3<f32>,  n_4 : vec3<f32>,  whole_1 : f32,  was_3 : f32) -> From_0
{
    var _S3 : From_0;
    _S3.p_2 = p_3;
    _S3.n_3 = n_4;
    _S3.whole_0 = whole_1;
    _S3.was_2 = was_3;
    return _S3;
}

struct Hit_0
{
     t_0 : f32,
     thing_3 : u32,
     triangle_0 : u32,
     uv_0 : vec2<f32>,
};

fn Hit_x24init_0( t_1 : f32,  thing_4 : u32,  triangle_1 : u32,  uv_1 : vec2<f32>) -> Hit_0
{
    var _S4 : Hit_0;
    _S4.t_0 = t_1;
    _S4.thing_3 = thing_4;
    _S4.triangle_0 = triangle_1;
    _S4.uv_0 = uv_1;
    return _S4;
}

fn enters_0( k_0 : u32,  o_0 : vec3<f32>,  i_0 : vec3<f32>,  far_3 : f32) -> f32
{
    var _S5 : u32 = k_0 * u32(2);
    var p_4 : vec3<f32> = (boxes_0[_S5].xyz - o_0) * i_0;
    var q_0 : vec3<f32> = (boxes_0[_S5 + u32(1)].xyz - o_0) * i_0;
    var _S6 : vec3<f32> = min(p_4, q_0);
    var _S7 : vec3<f32> = max(p_4, q_0);
    var _S8 : f32 = max(max(_S6.x, _S6.y), max(_S6.z, 0.0f));
    var _S9 : f32;
    if((_S8 <= (min(min(_S7.x, _S7.y), min(_S7.z, far_3)) * 1.0000003576278687f)))
    {
        _S9 = _S8;
    }
    else
    {
        _S9 = 1.00000001504746622e+30f;
    }
    return _S9;
}

fn meets_0( o_1 : vec3<f32>,  d_0 : vec3<f32>,  far_4 : f32,  any_0 : bool,  which_0 : u32,  h_1 : ptr<function, Hit_0>) -> bool
{
    (*h_1) = Hit_x24init_0(0.0f, u32(0), u32(0), vec2<f32>(0.0f));
    (*h_1).t_0 = far_4;
    var stack_0 : array<u32, i32(48)>;
    stack_0[i32(0)] = u32(0);
    var _S10 : vec3<f32> = vec3<f32>(1.0f);
    var _S11 : vec3<f32> = _S10 / d_0;
    var inner_0 : i32 = i32(-1);
    var O_0 : vec3<f32> = o_1;
    var I_0 : vec3<f32> = _S11;
    var D_0 : vec3<f32> = d_0;
    var now_1 : u32 = u32(0);
    var got_0 : bool = false;
    var n_5 : i32 = i32(1);
    loop
    {
        if((n_5 > i32(0)))
        {
        }
        else
        {
            break;
        }
        var _S12 : bool;
        if((inner_0 >= i32(0)))
        {
            _S12 = (n_5 <= inner_0);
        }
        else
        {
            _S12 = false;
        }
        var inner_1 : i32;
        var O_1 : vec3<f32>;
        var I_1 : vec3<f32>;
        var D_1 : vec3<f32>;
        if(_S12)
        {
            var _S13 : vec3<f32> = _S10 / d_0;
            O_1 = o_1;
            I_1 = _S13;
            inner_1 = i32(-1);
            D_1 = d_0;
        }
        else
        {
            O_1 = O_0;
            I_1 = I_0;
            inner_1 = inner_0;
            D_1 = D_0;
        }
        var n_6 : i32 = n_5 - i32(1);
        var _S14 : u32 = stack_0[n_6] * u32(2);
        var first_1 : u32 = (bitcast<u32>((boxes_0[_S14].w)));
        var many_0 : u32 = (bitcast<u32>((boxes_0[_S14 + u32(1)].w)));
        var n_7 : i32;
        var n_8 : i32;
        var now_2 : u32;
        var got_1 : bool;
        if(many_0 == u32(0))
        {
            var a_0 : f32 = enters_0(first_1, O_1, I_1, (*h_1).t_0);
            var _S15 : u32 = first_1 + u32(1);
            var b_0 : f32 = enters_0(_S15, O_1, I_1, (*h_1).t_0);
            var near_0 : bool = (a_0 <= b_0);
            if(((max(a_0, b_0)) < 1.00000001504746622e+30f))
            {
                var _S16 : i32 = n_6 + i32(1);
                if(near_0)
                {
                    now_2 = _S15;
                }
                else
                {
                    now_2 = first_1;
                }
                stack_0[n_6] = now_2;
                n_8 = _S16;
            }
            else
            {
                n_8 = n_6;
            }
            if(((min(a_0, b_0)) < 1.00000001504746622e+30f))
            {
                var _S17 : i32 = n_8 + i32(1);
                var _S18 : i32 = n_8;
                if(near_0)
                {
                    now_2 = first_1;
                }
                else
                {
                    now_2 = _S15;
                }
                stack_0[_S18] = now_2;
                n_7 = _S17;
            }
            else
            {
                n_7 = n_8;
            }
            inner_0 = inner_1;
            O_0 = O_1;
            I_0 = I_1;
            D_0 = D_1;
            got_1 = got_0;
            n_8 = n_7;
        }
        else
        {
            var O_2 : vec3<f32>;
            var I_2 : vec3<f32>;
            var D_2 : vec3<f32>;
            if((inner_1 < i32(0)))
            {
                var _S19 : vec4<u32> = things_0[first_1].of_0;
                if(((which_0 & ((u32(1) + (((things_0[first_1].of_0.w) >> (u32(31)))))))) == u32(0))
                {
                    inner_0 = inner_1;
                    O_0 = O_1;
                    I_0 = I_1;
                    D_0 = D_1;
                    now_1 = first_1;
                    n_5 = n_6;
                    continue;
                }
                var m_0 : mat3x3<f32> = mat3x3<f32>(things_0[first_1].r_0[i32(0)].xyz, things_0[first_1].r_0[i32(1)].xyz, things_0[first_1].r_0[i32(2)].xyz);
                var a_1 : vec3<f32> = vec3<f32>(m_0[i32(0)].x, m_0[i32(1)].x, m_0[i32(2)].x);
                var b_1 : vec3<f32> = vec3<f32>(m_0[i32(0)].y, m_0[i32(1)].y, m_0[i32(2)].y);
                var c_0 : vec3<f32> = vec3<f32>(m_0[i32(0)].z, m_0[i32(1)].z, m_0[i32(2)].z);
                var bc_0 : vec3<f32> = cross(b_1, c_0);
                var ca_0 : vec3<f32> = cross(c_0, a_1);
                var ab_0 : vec3<f32> = cross(a_1, b_1);
                var from_0 : vec3<f32> = o_1 - vec3<f32>(things_0[first_1].r_0[i32(0)].w, things_0[first_1].r_0[i32(1)].w, things_0[first_1].r_0[i32(2)].w);
                var det_0 : f32 = dot(a_1, bc_0);
                if(((abs(det_0)) < 1.00000000317107685e-30f))
                {
                    inner_0 = inner_1;
                    O_0 = O_1;
                    I_0 = I_1;
                    D_0 = D_1;
                    now_1 = first_1;
                    n_5 = n_6;
                    continue;
                }
                var _S20 : vec3<f32> = vec3<f32>(det_0);
                var _S21 : vec3<f32> = vec3<f32>(dot(from_0, bc_0), dot(from_0, ca_0), dot(from_0, ab_0)) / _S20;
                var D_3 : vec3<f32> = vec3<f32>(dot(d_0, bc_0), dot(d_0, ca_0), dot(d_0, ab_0)) / _S20;
                var _S22 : vec3<f32> = _S10 / D_3;
                var _S23 : i32 = n_6 + i32(1);
                stack_0[n_6] = _S19.y;
                n_7 = n_6;
                O_2 = _S21;
                I_2 = _S22;
                D_2 = D_3;
                now_2 = first_1;
                got_1 = got_0;
                n_8 = _S23;
            }
            else
            {
                got_1 = got_0;
                now_2 = first_1;
                loop
                {
                    if((now_2 < (first_1 + many_0)))
                    {
                    }
                    else
                    {
                        break;
                    }
                    var t_2 : vec4<u32> = triangles_0[now_2];
                    var p_5 : vec3<f32> = points_0[t_2.x].p_1.xyz;
                    var e_0 : vec3<f32> = points_0[t_2.y].p_1.xyz - p_5;
                    var f_0 : vec3<f32> = points_0[t_2.z].p_1.xyz - p_5;
                    var P_0 : vec3<f32> = cross(D_1, f_0);
                    var det_1 : f32 = dot(e_0, P_0);
                    if(det_1 == 0.0f)
                    {
                        now_2 = now_2 + u32(1);
                        continue;
                    }
                    var T_0 : vec3<f32> = O_1 - p_5;
                    var Q_0 : vec3<f32> = cross(T_0, e_0);
                    var u_0 : f32 = dot(T_0, P_0) / det_1;
                    var v_1 : f32 = dot(D_1, Q_0) / det_1;
                    var z_1 : f32 = dot(f_0, Q_0) / det_1;
                    var _S24 : bool;
                    if((u_0 < 0.0f))
                    {
                        _S24 = true;
                    }
                    else
                    {
                        _S24 = (v_1 < 0.0f);
                    }
                    var _S25 : bool;
                    if(_S24)
                    {
                        _S25 = true;
                    }
                    else
                    {
                        _S25 = ((u_0 + v_1) > 1.0f);
                    }
                    var _S26 : bool;
                    if(_S25)
                    {
                        _S26 = true;
                    }
                    else
                    {
                        _S26 = (z_1 <= 0.0f);
                    }
                    var _S27 : bool;
                    if(_S26)
                    {
                        _S27 = true;
                    }
                    else
                    {
                        _S27 = (z_1 >= ((*h_1).t_0));
                    }
                    if(_S27)
                    {
                        now_2 = now_2 + u32(1);
                        continue;
                    }
                    (*h_1).t_0 = z_1;
                    (*h_1).uv_0 = vec2<f32>(u_0, v_1);
                    (*h_1).triangle_0 = now_2;
                    (*h_1).thing_3 = now_1;
                    if(any_0)
                    {
                        return true;
                    }
                    got_1 = true;
                    now_2 = now_2 + u32(1);
                }
                n_7 = inner_1;
                O_2 = O_1;
                I_2 = I_1;
                D_2 = D_1;
                now_2 = now_1;
                n_8 = n_6;
            }
            inner_0 = n_7;
            O_0 = O_2;
            I_0 = I_2;
            D_0 = D_2;
            now_1 = now_2;
        }
        got_0 = got_1;
        n_5 = n_8;
    }
    return got_0;
}

fn bright_0( c_1 : vec3<f32>) -> f32
{
    return dot(c_1, vec3<f32>(0.30000001192092896f, 0.60000002384185791f, 0.10000000149011612f));
}

fn reach_0( e_1 : ptr<function, Lamp_std430_0>,  far_5 : f32,  c_2 : f32) -> f32
{
    var k_1 : f32 = pow(max(far_5, 0.0099999997764825821f), - (*e_1).x_1.x);
    var _S28 : f32 = (*e_1).x_1.y;
    var k_2 : f32;
    if((_S28 > 0.0f))
    {
        var z_2 : f32 = saturate(1.0f - pow(far_5 / _S28, 4.0f));
        k_2 = k_1 * (z_2 * z_2);
    }
    else
    {
        k_2 = k_1;
    }
    if(((*e_1).at_0.w) == 3.0f)
    {
        k_2 = k_2 * smoothstep((*e_1).y_1.x, (*e_1).y_1.y, c_2);
    }
    return k_2;
}

fn asked_0( e_2 : ptr<function, Lamp_std430_0>,  p_6 : vec3<f32>,  n_9 : vec3<f32>) -> f32
{
    var much_0 : f32 = bright_0((*e_2).gives_0.xyz);
    var _S29 : vec4<f32> = (*e_2).at_0;
    var _S30 : f32 = (*e_2).at_0.w;
    if(_S30 == 2.0f)
    {
        return much_0 * saturate(0.019999999552965164f - dot(n_9, (*e_2).to_0.xyz));
    }
    var v_2 : vec3<f32> = _S29.xyz - p_6;
    var far_6 : f32 = length(v_2);
    var _S31 : bool;
    if(_S30 == 1.0f)
    {
        _S31 = true;
    }
    else
    {
        _S31 = _S30 == 3.0f;
    }
    if(_S31)
    {
        var _S32 : f32 = reach_0(&((*e_2)), far_6, - dot(v_2, (*e_2).to_0.xyz) / far_6);
        return much_0 * _S32 * saturate(dot(v_2, n_9) / far_6);
    }
    var _S33 : vec4<f32> = (*e_2).x_1;
    var _S34 : vec3<f32> = (*e_2).x_1.xyz;
    var xx_0 : f32 = dot(_S34, _S34);
    var _S35 : vec3<f32> = (*e_2).y_1.xyz;
    var yy_0 : f32 = dot(_S35, _S35);
    var wide_0 : f32 = sqrt(xx_0 + yy_0);
    var over_0 : f32 = - dot(v_2, (*e_2).to_0.xyz);
    if((over_0 <= 0.0f))
    {
        return 0.0f;
    }
    var near_1 : f32 = length(v_2 + (_S34 * vec3<f32>(clamp(- dot(v_2, _S34) / xx_0, -1.0f, 1.0f)) + _S35 * vec3<f32>(clamp(- dot(v_2, _S35) / yy_0, -1.0f, 1.0f))));
    var all_0 : f32 = _S33.w * over_0;
    return much_0 * all_0 / (near_1 * near_1 * near_1 + all_0) * saturate((dot(v_2, n_9) + wide_0) / (far_6 + wide_0));
}

fn upon_0( b_2 : From_0,  l_0 : ptr<function, Lamp_std430_0>,  at_1 : vec3<f32>) -> f32
{
    var _S36 : bool;
    if(((b_2.was_2) >= 1.0e+06f))
    {
        _S36 = true;
    }
    else
    {
        _S36 = ((b_2.whole_0) <= 0.0f);
    }
    if(_S36)
    {
        return 1.0f;
    }
    var v_3 : vec3<f32> = at_1 - b_2.p_2;
    var far_7 : f32 = length(v_3);
    var _S37 : f32 = far_7 * far_7 / (max(abs(dot(v_3 / vec3<f32>(far_7), (*l_0).to_0.xyz)), 9.99999997475242708e-07f) * (*l_0).x_1.w);
    var _S38 : f32 = asked_0(&((*l_0)), b_2.p_2, b_2.n_3);
    var p_7 : f32 = _S37 * _S38 / b_2.whole_0;
    var _S39 : f32 = b_2.was_2 * b_2.was_2;
    return _S39 / (_S39 + p_7 * p_7);
}

fn lamp_0( o_2 : vec3<f32>,  d_1 : vec3<f32>,  far_8 : f32,  b_3 : From_0) -> vec3<f32>
{
    var _S40 : vec3<f32> = vec3<f32>(vec3<i32>(i32(0)));
    var i_1 : u32 = u32(0);
    var got_2 : vec3<f32> = _S40;
    loop
    {
        if((i_1 < (job_0.lamps_0)))
        {
        }
        else
        {
            break;
        }
        var _S41 : Lamp_std430_0 = lamps_1[i_1];
        var _S42 : vec4<f32> = _S41.at_0;
        if((_S41.at_0.w) != 0.0f)
        {
            i_1 = i_1 + u32(1);
            continue;
        }
        var _S43 : vec3<f32> = _S41.to_0.xyz;
        var c_3 : f32 = - dot(d_1, _S43);
        if((c_3 <= 0.0f))
        {
            i_1 = i_1 + u32(1);
            continue;
        }
        var _S44 : vec3<f32> = _S42.xyz;
        var t_3 : f32 = dot(o_2 - _S44, _S43) / c_3;
        var _S45 : bool;
        if((t_3 <= 0.0f))
        {
            _S45 = true;
        }
        else
        {
            _S45 = (t_3 >= far_8);
        }
        if(_S45)
        {
            i_1 = i_1 + u32(1);
            continue;
        }
        var _S46 : vec3<f32> = o_2 + d_1 * vec3<f32>(t_3);
        var q_1 : vec3<f32> = _S46 - _S44;
        var _S47 : vec3<f32> = _S41.x_1.xyz;
        var _S48 : bool;
        if(((abs(dot(q_1, _S47))) > (dot(_S47, _S47))))
        {
            _S48 = true;
        }
        else
        {
            var _S49 : vec3<f32> = _S41.y_1.xyz;
            _S48 = ((abs(dot(q_1, _S49))) > (dot(_S49, _S49)));
        }
        if(_S48)
        {
            i_1 = i_1 + u32(1);
            continue;
        }
        var _S50 : vec3<f32> = _S41.gives_0.xyz;
        var _S51 : f32 = upon_0(b_3, &(_S41), _S46);
        got_2 = got_2 + _S50 * vec3<f32>(_S51);
        i_1 = i_1 + u32(1);
    }
    return got_2;
}

fn sky_1( d_2 : vec3<f32>) -> vec3<f32>
{
    return mix(job_0.ground_0.xyz, job_0.sky_0.xyz, vec3<f32>((dot(d_2, job_0.up_0.xyz) * 0.5f + 0.5f)));
}

fn picture_0( which_1 : i32,  uv_2 : vec2<f32>) -> vec4<f32>
{
    var k_3 : u32 = u32(which_1) * u32(8);
    var _S52 : u32 = pictures_0[k_3];
    var w_2 : u32 = pictures_0[k_3 + u32(1)];
    var h_2 : u32 = pictures_0[k_3 + u32(2)];
    var how_0 : u32 = pictures_0[k_3 + u32(3)];
    var _S53 : vec2<f32> = uv_2 * vec2<f32>((bitcast<f32>((pictures_0[k_3 + u32(4)]))), (bitcast<f32>((pictures_0[k_3 + u32(5)])))) + vec2<f32>((bitcast<f32>((pictures_0[k_3 + u32(6)]))), (bitcast<f32>((pictures_0[k_3 + u32(7)]))));
    var _S54 : bool = ((how_0 & (u32(2)))) != u32(0);
    var f_1 : vec2<f32>;
    if(_S54)
    {
        f_1 = saturate(_S53);
    }
    else
    {
        f_1 = _S53 - floor(_S53);
    }
    var p_8 : vec2<f32> = f_1 * vec2<f32>(f32(w_2), f32(h_2)) - vec2<f32>(0.5f);
    var _S55 : vec2<f32> = floor(p_8);
    var f_2 : vec2<f32> = p_8 - _S55;
    var _S56 : vec2<i32> = vec2<i32>(_S55);
    if(((how_0 & (u32(8)))) != u32(0))
    {
        f_1 = round(f_2);
    }
    else
    {
        f_1 = f_2;
    }
    var _S57 : vec4<f32> = vec4<f32>(vec4<i32>(i32(0)));
    var i_2 : i32 = i32(0);
    var all_1 : vec4<f32> = _S57;
    loop
    {
        if((i_2 < i32(4)))
        {
        }
        else
        {
            break;
        }
        var _S58 : i32 = (i_2 & (i32(1)));
        var _S59 : i32 = (i_2 >> (u32(1)));
        var r_1 : vec2<i32> = _S56 + vec2<i32>(_S58, _S59);
        var size_0 : vec2<i32> = vec2<i32>(i32(w_2), i32(h_2));
        var r_2 : vec2<i32>;
        if(_S54)
        {
            r_2 = clamp(r_1, vec2<i32>(i32(0)), size_0 - vec2<i32>(i32(1)));
        }
        else
        {
            var _S60 : vec2<i32> = (r_1 + size_0) % size_0;
            r_2 = _S60;
        }
        var c_4 : u32 = pictures_0[_S52 + u32(r_2.y) * w_2 + u32(r_2.x)];
        var one_0 : vec4<f32> = vec4<f32>(f32((c_4 & (u32(255)))), f32((((c_4 >> (u32(8)))) & (u32(255)))), f32((((c_4 >> (u32(16)))) & (u32(255)))), f32((c_4 >> (u32(24))))) / vec4<f32>(255.0f);
        if(((how_0 & (u32(4)))) != u32(0))
        {
            one_0[i32(3)] = 1.0f;
        }
        if(((how_0 & (u32(1)))) != u32(0))
        {
            var _S61 : vec3<f32> = select(pow((one_0.xyz + vec3<f32>(0.054999999701976776f)) / vec3<f32>(1.0549999475479126f), vec3<f32>(2.4000000953674316f)), one_0.xyz / vec3<f32>(12.920000076293945f), ((one_0.xyz) <= vec3<f32>(0.040449999272823334f)));
            one_0.x = _S61.x;
            one_0.y = _S61.y;
            one_0.z = _S61.z;
        }
        var _S62 : vec4<f32> = one_0;
        var _S63 : f32;
        if(_S58 != i32(0))
        {
            _S63 = f_1.x;
        }
        else
        {
            _S63 = 1.0f - f_1.x;
        }
        var _S64 : vec4<f32> = _S62 * vec4<f32>(_S63);
        var _S65 : f32;
        if(_S59 != i32(0))
        {
            _S65 = f_1.y;
        }
        else
        {
            _S65 = 1.0f - f_1.y;
        }
        var all_2 : vec4<f32> = all_1 + _S64 * vec4<f32>(_S65);
        i_2 = i_2 + i32(1);
        all_1 = all_2;
    }
    return all_1;
}

struct Place_0
{
     p_9 : vec3<f32>,
     flat_0 : vec3<f32>,
     n_10 : vec3<f32>,
     ink_4 : vec3<f32>,
     glow_1 : vec3<f32>,
     takes_1 : vec3<f32>,
     rough_0 : f32,
     metal_0 : f32,
     through_0 : f32,
     bends_0 : f32,
     opacity_0 : f32,
     out_0 : bool,
     unlit_0 : bool,
};

fn turned_0( _S66 : u32,  _S67 : vec3<f32>) -> vec3<f32>
{
    var a_2 : vec3<f32> = vec3<f32>(things_0[_S66].r_0[i32(0)].x, things_0[_S66].r_0[i32(1)].x, things_0[_S66].r_0[i32(2)].x);
    var b_4 : vec3<f32> = vec3<f32>(things_0[_S66].r_0[i32(0)].y, things_0[_S66].r_0[i32(1)].y, things_0[_S66].r_0[i32(2)].y);
    var c_5 : vec3<f32> = vec3<f32>(things_0[_S66].r_0[i32(0)].z, things_0[_S66].r_0[i32(1)].z, things_0[_S66].r_0[i32(2)].z);
    var _S68 : vec3<f32> = cross(b_4, c_5);
    var m_1 : vec3<f32> = _S68 * vec3<f32>(_S67.x) + cross(c_5, a_2) * vec3<f32>(_S67.y) + cross(a_2, b_4) * vec3<f32>(_S67.z);
    var _S69 : vec3<f32>;
    if(((dot(a_2, _S68)) < 0.0f))
    {
        _S69 = - m_1;
    }
    else
    {
        _S69 = m_1;
    }
    return _S69;
}

fn place_0( h_3 : Hit_0,  o_3 : vec3<f32>,  d_3 : vec3<f32>) -> Place_0
{
    var _S70 : u32 = h_3.thing_3;
    var t_4 : vec4<u32> = triangles_0[h_3.triangle_0];
    var a_3 : Point_std430_0 = points_0[t_4.x];
    var b_5 : Point_std430_0 = points_0[t_4.y];
    var c_6 : Point_std430_0 = points_0[t_4.z];
    var w_3 : vec3<f32> = vec3<f32>(1.0f - h_3.uv_0.x - h_3.uv_0.y, h_3.uv_0);
    var x_5 : Place_0;
    x_5.p_9 = o_3 + d_3 * vec3<f32>(h_3.t_0);
    var _S71 : vec3<f32> = a_3.p_1.xyz;
    var _S72 : vec3<f32> = b_5.p_1.xyz - _S71;
    var _S73 : vec3<f32> = c_6.p_1.xyz - _S71;
    x_5.flat_0 = normalize(turned_0(h_3.thing_3, cross(_S72, _S73)));
    var _S74 : f32 = w_3.x;
    var _S75 : f32 = w_3.y;
    var _S76 : f32 = w_3.z;
    x_5.n_10 = normalize(turned_0(h_3.thing_3, a_3.n_0.xyz * vec3<f32>(_S74) + b_5.n_0.xyz * vec3<f32>(_S75) + c_6.n_0.xyz * vec3<f32>(_S76)));
    var _S77 : vec2<f32> = vec2<f32>(a_3.p_1.w, a_3.n_0.w);
    var _S78 : vec2<f32> = vec2<f32>(b_5.p_1.w, b_5.n_0.w);
    var _S79 : vec2<f32> = vec2<f32>(c_6.p_1.w, c_6.n_0.w);
    var uv_3 : vec2<f32> = _S77 * vec2<f32>(_S74) + _S78 * vec2<f32>(_S75) + _S79 * vec2<f32>(_S76);
    var m_2 : Stuff_std430_0 = stuffs_0[things_0[_S70].of_0.z + t_4.w];
    x_5.ink_4 = m_2.ink_0.xyz;
    x_5.rough_0 = m_2.ink_0.w;
    x_5.metal_0 = m_2.kind_0.x;
    x_5.through_0 = m_2.kind_0.y;
    x_5.bends_0 = m_2.kind_0.z;
    x_5.opacity_0 = m_2.kind_0.w;
    x_5.glow_1 = m_2.glow_0.xyz;
    x_5.unlit_0 = ((m_2.glow_0.w) > 0.0f);
    x_5.takes_1 = m_2.takes_0.xyz;
    var _S80 : f32 = m_2.maps_0.x;
    if((_S80 >= 0.0f))
    {
        var k_4 : vec4<f32> = picture_0(i32(_S80), uv_3);
        x_5.ink_4 = x_5.ink_4 * k_4.xyz;
        x_5.opacity_0 = x_5.opacity_0 * k_4.w;
    }
    var _S81 : f32 = m_2.maps_0.y;
    if((_S81 >= 0.0f))
    {
        var k_5 : vec4<f32> = picture_0(i32(_S81), uv_3);
        x_5.rough_0 = x_5.rough_0 * k_5.y;
        x_5.metal_0 = x_5.metal_0 * k_5.z;
    }
    var _S82 : f32 = m_2.maps_0.w;
    if((_S82 >= 0.0f))
    {
        var _S83 : vec4<f32> = picture_0(i32(_S82), uv_3);
        x_5.glow_1 = x_5.glow_1 * _S83.xyz;
    }
    var _S84 : f32 = m_2.maps_0.z;
    if((_S84 >= 0.0f))
    {
        var g_0 : vec2<f32> = _S78 - _S77;
        var k_6 : vec2<f32> = _S79 - _S77;
        var _S85 : f32 = k_6.y;
        var _S86 : f32 = g_0.y;
        var det_2 : f32 = g_0.x * _S85 - k_6.x * _S86;
        if(((abs(det_2)) > 9.999999960041972e-13f))
        {
            var u_1 : vec3<f32> = (_S72 * vec3<f32>(_S85) - _S73 * vec3<f32>(_S86)) / vec3<f32>(det_2);
            var u_2 : vec3<f32> = vec3<f32>(dot(things_0[_S70].r_0[i32(0)].xyz, u_1), dot(things_0[_S70].r_0[i32(1)].xyz, u_1), dot(things_0[_S70].r_0[i32(2)].xyz, u_1));
            var u_3 : vec3<f32> = normalize(u_2 - x_5.n_10 * vec3<f32>(dot(u_2, x_5.n_10)));
            var _S87 : vec3<f32> = cross(x_5.n_10, u_3);
            var _S88 : f32;
            if((det_2 < 0.0f))
            {
                _S88 = -1.0f;
            }
            else
            {
                _S88 = 1.0f;
            }
            var v_4 : vec3<f32> = _S87 * vec3<f32>(_S88);
            var _S89 : vec4<f32> = picture_0(i32(_S84), uv_3);
            var q_2 : vec3<f32> = _S89.xyz * vec3<f32>(2.0f) - vec3<f32>(1.0f);
            x_5.n_10 = normalize(u_3 * vec3<f32>(q_2.x) + v_4 * vec3<f32>(q_2.y) + x_5.n_10 * vec3<f32>(q_2.z));
        }
    }
    var _S90 : bool = ((dot(x_5.flat_0, d_3)) > 0.0f);
    x_5.out_0 = _S90;
    if(_S90)
    {
        x_5.flat_0 = - x_5.flat_0;
        x_5.n_10 = - x_5.n_10;
        var _S91 : bool;
        if((m_2.takes_0.w) == 0.0f)
        {
            _S91 = (x_5.through_0) == 0.0f;
        }
        else
        {
            _S91 = false;
        }
        if(_S91)
        {
            x_5.opacity_0 = 0.0f;
        }
    }
    var k_7 : f32 = dot(x_5.n_10, - d_3);
    if((k_7 < 0.0010000000474974513f))
    {
        x_5.n_10 = normalize(x_5.n_10 - d_3 * vec3<f32>((0.0010000000474974513f - k_7)));
    }
    x_5.rough_0 = clamp(x_5.rough_0, 0.029999999329447746f, 1.0f);
    return x_5;
}

fn seen_0( c_7 : ptr<uniform, Eye_std140_0>,  p_10 : vec3<f32>) -> vec2<f32>
{
    var v_5 : vec3<f32> = p_10 - (*c_7).p_0.xyz;
    var z_3 : f32 = - dot(v_5, (*c_7).z_0.xyz);
    return vec2<f32>(dot(v_5, (*c_7).x_0.xyz) / (z_3 * (*c_7).x_0.w), - dot(v_5, (*c_7).y_0.xyz) / (z_3 * (*c_7).y_0.w));
}

fn across_0( n_11 : vec3<f32>,  a_4 : ptr<function, vec3<f32>>,  b_6 : ptr<function, vec3<f32>>)
{
    var _S92 : f32 = n_11.z;
    var s_1 : f32;
    if((_S92 >= 0.0f))
    {
        s_1 = 1.0f;
    }
    else
    {
        s_1 = -1.0f;
    }
    var k_8 : f32 = -1.0f / (s_1 + _S92);
    var _S93 : f32 = n_11.x;
    var _S94 : f32 = n_11.y;
    var m_3 : f32 = _S93 * _S94 * k_8;
    (*a_4) = vec3<f32>(1.0f + s_1 * _S93 * _S93 * k_8, s_1 * m_3, - s_1 * _S93);
    (*b_6) = vec3<f32>(m_3, s_1 + _S94 * _S94 * k_8, - _S94);
    return;
}

fn facet_0( n_12 : vec3<f32>,  a_5 : f32,  v_6 : vec3<f32>) -> vec3<f32>
{
    var t_5 : vec3<f32>;
    var b_7 : vec3<f32>;
    across_0(n_12, &(t_5), &(b_7));
    var w_4 : vec3<f32> = normalize(vec3<f32>(a_5 * dot(v_6, t_5), a_5 * dot(v_6, b_7), dot(v_6, n_12)));
    var _S95 : f32 = chance_0();
    var turn_0 : f32 = _S95 * 2.0f * 3.1415927410125732f;
    var _S96 : f32 = chance_0();
    var _S97 : f32 = w_4.z;
    var z_4 : f32 = (1.0f - _S96) * (1.0f + _S97) - _S97;
    var r_3 : f32 = sqrt(saturate(1.0f - z_4 * z_4));
    var c_8 : vec3<f32> = vec3<f32>(r_3 * cos(turn_0), r_3 * sin(turn_0), z_4) + w_4;
    var h_4 : vec3<f32> = normalize(vec3<f32>(a_5 * c_8.x, a_5 * c_8.y, max(9.99999997475242708e-07f, c_8.z)));
    return normalize(t_5 * vec3<f32>(h_4.x) + b_7 * vec3<f32>(h_4.y) + n_12 * vec3<f32>(h_4.z));
}

fn spread_0( nh_0 : f32,  a_6 : f32) -> f32
{
    var a2_0 : f32 = a_6 * a_6;
    var x_6 : f32 = nh_0 * nh_0 * (a2_0 - 1.0f) + 1.0f;
    return a2_0 / max(3.1415927410125732f * x_6 * x_6, 9.999999960041972e-13f);
}

fn hidden_0( nv_0 : f32,  a_7 : f32) -> f32
{
    var _S98 : f32 = a_7 * a_7;
    return 2.0f * nv_0 / max(nv_0 + sqrt(_S98 + (1.0f - _S98) * nv_0 * nv_0), 9.99999971718068537e-10f);
}

fn shine_0( x_7 : Place_0) -> vec3<f32>
{
    return mix(vec3<f32>(0.039999999105930328f), x_7.ink_4, vec3<f32>(x_7.metal_0));
}

fn edge_0( f0_0 : vec3<f32>,  c_9 : f32) -> vec3<f32>
{
    return f0_0 + (vec3<f32>(1.0f) - f0_0) * vec3<f32>(pow(saturate(1.0f - c_9), 5.0f));
}

fn shiny_0( x_8 : Place_0,  v_7 : vec3<f32>) -> f32
{
    var _S99 : vec3<f32> = vec3<f32>(0.33000001311302185f);
    var a_8 : f32 = dot(edge_0(shine_0(x_8), dot(x_8.n_10, v_7)), _S99);
    return clamp(a_8 / max(a_8 + dot(x_8.ink_4 * vec3<f32>((1.0f - x_8.metal_0)), _S99), 9.9999997473787516e-05f), 0.15000000596046448f, 1.0f);
}

fn sends_0( x_9 : Place_0,  v_8 : vec3<f32>,  l_1 : vec3<f32>) -> vec4<f32>
{
    var nl_0 : f32 = dot(x_9.n_10, l_1);
    var nv_1 : f32 = dot(x_9.n_10, v_8);
    var _S100 : bool;
    if((nl_0 <= 0.0f))
    {
        _S100 = true;
    }
    else
    {
        _S100 = (nv_1 <= 0.0f);
    }
    if(_S100)
    {
        _S100 = true;
    }
    else
    {
        _S100 = ((dot(x_9.flat_0, l_1)) <= 0.0f);
    }
    if(_S100)
    {
        return vec4<f32>(vec4<i32>(i32(0)));
    }
    var _S101 : f32 = x_9.rough_0;
    var a_9 : f32 = _S101 * _S101;
    var h_5 : vec3<f32> = normalize(v_8 + l_1);
    var d_4 : f32 = spread_0(saturate(dot(x_9.n_10, h_5)), a_9);
    var g_1 : f32 = hidden_0(nv_1, a_9);
    var s_2 : f32 = shiny_0(x_9, v_8);
    var f_3 : vec3<f32> = edge_0(shine_0(x_9), dot(v_8, h_5));
    var _S102 : f32 = 4.0f * nv_1;
    return vec4<f32>(f_3 * vec3<f32>((d_4 * g_1 * hidden_0(nl_0, a_9) / _S102)) + (vec3<f32>(1.0f) - f_3) * x_9.ink_4 * vec3<f32>((1.0f - x_9.metal_0)) * vec3<f32>(nl_0) / vec3<f32>(3.1415927410125732f), s_2 * d_4 * g_1 / _S102 + (1.0f - s_2) * nl_0 / 3.1415927410125732f);
}

fn passes_0( o_4 : vec3<f32>,  d_5 : vec3<f32>,  far_9 : f32) -> vec3<f32>
{
    var h_6 : Hit_0;
    var _S103 : bool = meets_0(o_4, d_5, far_9, true, u32(1), &(h_6));
    if(_S103)
    {
        return vec3<f32>(vec3<i32>(i32(0)));
    }
    if((job_0.ground_0.w) == 0.0f)
    {
        return vec3<f32>(vec3<i32>(i32(1)));
    }
    var _S104 : vec3<f32> = vec3<f32>(vec3<i32>(i32(1)));
    var _S105 : vec3<f32> = o_4;
    var i_3 : i32 = i32(0);
    var _S106 : f32 = far_9;
    var left_0 : vec3<f32> = _S104;
    loop
    {
        if((i_3 < i32(12)))
        {
        }
        else
        {
            break;
        }
        var _S107 : bool = meets_0(_S105, d_5, _S106, false, u32(2), &(h_6));
        if(!_S107)
        {
            return left_0;
        }
        var x_10 : Place_0 = place_0(h_6, _S105, d_5);
        var _S108 : vec3<f32> = vec3<f32>(1.0f);
        var _S109 : vec3<f32>;
        if(x_10.out_0)
        {
            _S109 = exp(- x_10.takes_1 * vec3<f32>(h_6.t_0));
        }
        else
        {
            _S109 = x_10.ink_4;
        }
        var left_1 : vec3<f32> = left_0 * mix(_S108, vec3<f32>(x_10.through_0) * _S109, vec3<f32>(x_10.opacity_0));
        if(((max(left_1.x, max(left_1.y, left_1.z))) < 0.0010000000474974513f))
        {
            return vec3<f32>(vec3<i32>(i32(0)));
        }
        var _S110 : f32 = max(9.9999997473787516e-05f, h_6.t_0 * 9.9999997473787516e-06f);
        var _S111 : vec3<f32> = x_10.p_9 + d_5 * vec3<f32>(_S110);
        var _S112 : f32 = _S106 - (h_6.t_0 + _S110);
        var _S113 : i32 = i_3 + i32(1);
        _S105 = _S111;
        i_3 = _S113;
        _S106 = _S112;
        left_0 = left_1;
    }
    return vec3<f32>(vec3<i32>(i32(0)));
}

fn lit_0( x_11 : Place_0,  v_9 : vec3<f32>,  from_1 : vec3<f32>,  whole_2 : ptr<function, f32>) -> vec3<f32>
{
    var _S114 : bool;
    (*whole_2) = 0.0f;
    var k_9 : u32 = u32(0);
    var mine_0 : f32 = 0.0f;
    var i_4 : u32 = u32(0);
    loop
    {
        if((i_4 < (job_0.lamps_0)))
        {
        }
        else
        {
            break;
        }
        var _S115 : Lamp_std430_0 = lamps_1[i_4];
        var _S116 : f32 = asked_0(&(_S115), from_1, x_11.n_10);
        (*whole_2) = (*whole_2) + _S116;
        if((_S116 > 0.0f))
        {
            var _S117 : f32 = chance_0();
            _S114 = ((_S117 * (*whole_2)) < _S116);
        }
        else
        {
            _S114 = false;
        }
        if(_S114)
        {
            k_9 = i_4;
            mine_0 = _S116;
        }
        i_4 = i_4 + u32(1);
    }
    if(((*whole_2) <= 0.0f))
    {
        return vec3<f32>(vec3<i32>(i32(0)));
    }
    var _S118 : Lamp_std430_0 = lamps_1[k_9];
    var p_11 : f32 = mine_0 / (*whole_2);
    var gives_1 : vec3<f32> = _S118.gives_0.xyz;
    var _S119 : vec4<f32> = _S118.at_0;
    var _S120 : f32 = _S118.at_0.w;
    var flat_1 : bool = _S120 == 0.0f;
    var _S121 : f32 = chance_0();
    var r_4 : f32 = sqrt(_S121);
    var _S122 : f32 = chance_0();
    var turn_1 : f32 = _S122 * 2.0f * 3.1415927410125732f;
    var far_10 : f32;
    var p_12 : f32;
    var l_2 : vec3<f32>;
    var gives_2 : vec3<f32>;
    if(_S120 == 2.0f)
    {
        var _S123 : vec3<f32> = _S118.to_0.xyz;
        var a_10 : vec3<f32>;
        var b_8 : vec3<f32>;
        across_0(_S123, &(a_10), &(b_8));
        var _S124 : vec3<f32> = normalize(- _S123 + (a_10 * vec3<f32>(cos(turn_1)) + b_8 * vec3<f32>(sin(turn_1))) * vec3<f32>(r_4) * vec3<f32>(_S118.x_1.w));
        far_10 = 1.0e+09f;
        l_2 = _S124;
        gives_2 = gives_1;
        p_12 = p_11;
    }
    else
    {
        var at_2 : vec3<f32> = _S119.xyz;
        if(flat_1)
        {
            var _S125 : vec3<f32> = _S118.x_1.xyz;
            var _S126 : f32 = chance_0();
            var _S127 : vec3<f32> = _S125 * vec3<f32>((2.0f * _S126 - 1.0f));
            var _S128 : vec3<f32> = _S118.y_1.xyz;
            var _S129 : f32 = chance_0();
            l_2 = at_2 + (_S127 + _S128 * vec3<f32>((2.0f * _S129 - 1.0f)));
        }
        else
        {
            l_2 = at_2;
        }
        var l_3 : vec3<f32> = l_2 - from_1;
        var far_11 : f32 = length(l_3);
        var l_4 : vec3<f32> = l_3 / vec3<f32>(far_11);
        var c_10 : f32 = - dot(l_4, _S118.to_0.xyz);
        if(flat_1)
        {
            if((c_10 <= 0.0f))
            {
                return vec3<f32>(vec3<i32>(i32(0)));
            }
            var p_13 : f32 = p_11 * (far_11 * far_11 / (c_10 * _S118.x_1.w));
            gives_2 = gives_1;
            far_10 = p_13;
        }
        else
        {
            var _S130 : f32 = reach_0(&(_S118), far_11, c_10);
            gives_2 = gives_1 * vec3<f32>(_S130);
            far_10 = p_11;
        }
        var _S131 : f32 = far_10;
        far_10 = far_11;
        l_2 = l_4;
        p_12 = _S131;
    }
    var f_4 : vec4<f32> = sends_0(x_11, v_9, l_2);
    var _S132 : vec3<f32> = f_4.xyz;
    if((all(((_S132 <= vec3<f32>(9.99999993922529029e-09f))))))
    {
        _S114 = true;
    }
    else
    {
        _S114 = (all(((gives_2 <= vec3<f32>(0.0f)))));
    }
    if(_S114)
    {
        return vec3<f32>(vec3<i32>(i32(0)));
    }
    var part_0 : f32;
    if(flat_1)
    {
        var _S133 : f32 = f_4.w;
        part_0 = p_12 / (p_12 * p_12 + _S133 * _S133);
    }
    else
    {
        part_0 = 1.0f / p_12;
    }
    var _S134 : vec3<f32> = _S132 * gives_2 * vec3<f32>(part_0);
    var _S135 : vec3<f32> = passes_0(from_1, l_2, far_10 * 0.99989998340606689f);
    return _S134 * _S135;
}

fn bounce_0( x_12 : Place_0,  v_10 : vec3<f32>) -> vec3<f32>
{
    var _S136 : f32 = chance_0();
    if((_S136 < (shiny_0(x_12, v_10))))
    {
        var _S137 : vec3<f32> = - v_10;
        var _S138 : f32 = x_12.rough_0;
        var _S139 : vec3<f32> = facet_0(x_12.n_10, _S138 * _S138, v_10);
        return reflect(_S137, _S139);
    }
    var t_6 : vec3<f32>;
    var b_9 : vec3<f32>;
    across_0(x_12.n_10, &(t_6), &(b_9));
    var u_4 : f32 = chance_0();
    var _S140 : f32 = chance_0();
    var turn_2 : f32 = _S140 * 2.0f * 3.1415927410125732f;
    var r_5 : f32 = sqrt(u_4);
    return normalize(t_6 * vec3<f32>((r_5 * cos(turn_2))) + b_9 * vec3<f32>((r_5 * sin(turn_2))) + x_12.n_10 * vec3<f32>(sqrt(1.0f - u_4)));
}

fn path_0( o_5 : vec3<f32>,  d_6 : vec3<f32>,  turn_3 : vec2<f32>) -> Seen_0
{
    var _S141 : vec3<f32> = vec3<f32>(0.0f);
    var s_3 : Seen_0 = Seen_x24init_0(_S141, _S141, _S141, 0.0f, u32(0), vec2<f32>(0.0f), false);
    var _S142 : vec3<f32> = vec3<f32>(vec3<i32>(i32(1)));
    s_3.ink_2 = _S142;
    s_3.thing_1 = u32(4294967295);
    s_3.n_1 = - d_6;
    var _S143 : vec3<f32> = vec3<f32>(vec3<i32>(i32(0)));
    var b_10 : From_0 = From_x24init_0(_S141, _S141, 0.0f, 0.0f);
    b_10.was_2 = -1.0f;
    var _S144 : bool = ((job_0.paths_0) > u32(1));
    var _S145 : vec3<f32> = o_5;
    var _S146 : vec3<f32> = d_6;
    var sent_0 : bool = false;
    var looked_0 : bool = false;
    var clear_0 : bool = _S144;
    var i_5 : u32 = u32(0);
    var turns_0 : u32 = u32(0);
    var left_2 : vec3<f32> = _S142;
    var light_3 : vec3<f32> = _S143;
    loop
    {
        var _S147 : bool;
        if((i_5 < (job_0.bounces_0 + u32(24))))
        {
            _S147 = (turns_0 < (job_0.bounces_0));
        }
        else
        {
            _S147 = false;
        }
        if(_S147)
        {
        }
        else
        {
            break;
        }
        var h_7 : Hit_0;
        var any_1 : bool = meets_0(_S145, _S146, 1.0e+09f, false, u32(3), &(h_7));
        var light_4 : vec3<f32>;
        var k_10 : f32;
        if(((b_10.was_2) > 0.0f))
        {
            if(any_1)
            {
                k_10 = h_7.t_0;
            }
            else
            {
                k_10 = 1.0e+09f;
            }
            light_4 = light_3 + left_2 * lamp_0(_S145, _S146, k_10, b_10);
        }
        else
        {
            light_4 = light_3;
        }
        if(!any_1)
        {
            if(s_3.straight_0)
            {
                sent_0 = true;
            }
            else
            {
                sent_0 = !sent_0;
            }
            s_3.straight_0 = sent_0;
            if(looked_0)
            {
                light_3 = light_4 + left_2 * sky_1(_S146);
            }
            else
            {
                light_3 = light_4;
            }
            break;
        }
        var x_13 : Place_0 = place_0(h_7, _S145, _S146);
        var on_0 : f32 = max(9.9999997473787516e-05f, h_7.t_0 * 9.9999997473787516e-06f) + 9.99999997475242708e-07f * length(x_13.p_9);
        var _S148 : bool;
        if((s_3.thing_1) == u32(4294967295))
        {
            _S148 = ((x_13.opacity_0) > 0.10000000149011612f);
        }
        else
        {
            _S148 = false;
        }
        if(_S148)
        {
            s_3.far_1 = distance(x_13.p_9, job_0.now_0.p_0.xyz);
            s_3.n_1 = x_13.n_10;
            s_3.thing_1 = h_7.thing_3;
            var t_7 : vec4<u32> = triangles_0[h_7.triangle_0];
            var w_5 : vec3<f32> = vec3<f32>(1.0f - h_7.uv_0.x - h_7.uv_0.y, h_7.uv_0);
            var p_14 : vec4<f32> = vec4<f32>(points_0[t_7.x].p_1.xyz * vec3<f32>(w_5.x) + points_0[t_7.y].p_1.xyz * vec3<f32>(w_5.y) + points_0[t_7.z].p_1.xyz * vec3<f32>(w_5.z), 1.0f);
            var _S149 : vec2<f32> = seen_0(&(job_0.was_0), vec3<f32>(dot(things_0[h_7.thing_3].was_1[i32(0)], p_14), dot(things_0[h_7.thing_3].was_1[i32(1)], p_14), dot(things_0[h_7.thing_3].was_1[i32(2)], p_14)));
            var _S150 : vec2<f32> = seen_0(&(job_0.now_0), x_13.p_9);
            s_3.moved_1 = (_S149 - _S150) * vec2<f32>(0.5f);
        }
        var _S151 : f32 = chance_0();
        var left_3 : vec3<f32>;
        var sent_1 : bool;
        if((_S151 >= (x_13.opacity_0)))
        {
            _S145 = x_13.p_9 + _S146 * vec3<f32>(on_0);
            sent_1 = sent_0;
            left_3 = left_2;
            light_3 = light_4;
            var _S152 : u32 = i_5 + u32(1);
            sent_0 = sent_1;
            i_5 = _S152;
            left_2 = left_3;
            continue;
        }
        var _S153 : bool;
        if(looked_0)
        {
            _S153 = clear_0;
        }
        else
        {
            _S153 = false;
        }
        var _S154 : bool;
        if(_S153)
        {
            _S154 = (s_3.thing_1) != u32(4294967295);
        }
        else
        {
            _S154 = false;
        }
        if(_S154)
        {
            s_3.thing_1 = s_3.thing_1 * u32(4099) + h_7.thing_3 + u32(1);
            s_3.n_1 = x_13.n_10;
        }
        var _S155 : bool;
        if(clear_0)
        {
            _S155 = ((x_13.rough_0) < 0.10000000149011612f);
        }
        else
        {
            _S155 = false;
        }
        var _S156 : bool;
        if(_S155)
        {
            if(((x_13.through_0) > 0.5f))
            {
                _S156 = true;
            }
            else
            {
                _S156 = ((x_13.metal_0) > 0.5f);
            }
        }
        else
        {
            _S156 = false;
        }
        var clear_1 : bool;
        if(_S156)
        {
            clear_1 = !x_13.unlit_0;
        }
        else
        {
            clear_1 = false;
        }
        var _S157 : bool;
        if(s_3.straight_0)
        {
            _S157 = true;
        }
        else
        {
            if(!clear_1)
            {
                _S157 = !sent_0;
            }
            else
            {
                _S157 = false;
            }
        }
        s_3.straight_0 = _S157;
        var left_4 : vec3<f32>;
        var looked_1 : bool;
        if(!looked_0)
        {
            if(x_13.unlit_0)
            {
                looked_1 = true;
            }
            else
            {
                looked_1 = ((x_13.through_0) > 0.0f);
            }
            if(looked_1)
            {
                left_4 = _S142;
            }
            else
            {
                left_4 = max(mix(x_13.ink_4, _S142, vec3<f32>(0.039999999105930328f)), vec3<f32>(0.019999999552965164f));
            }
            s_3.ink_2 = left_4;
            looked_1 = true;
        }
        else
        {
            looked_1 = looked_0;
        }
        var light_5 : vec3<f32> = light_4 + left_2 * x_13.glow_1;
        if(x_13.unlit_0)
        {
            var light_6 : vec3<f32> = light_5 + left_2 * x_13.ink_4;
            looked_0 = looked_1;
            light_3 = light_6;
            break;
        }
        var v_11 : vec3<f32> = - _S146;
        var _S158 : bool;
        if(((x_13.through_0) > 0.0f))
        {
            var _S159 : f32 = chance_0();
            _S158 = (_S159 < (x_13.through_0));
        }
        else
        {
            _S158 = false;
        }
        var n_13 : vec3<f32>;
        var light_7 : vec3<f32>;
        var left_5 : vec3<f32>;
        var turns_1 : u32;
        if(_S158)
        {
            if(x_13.out_0)
            {
                left_4 = left_2 * exp(- x_13.takes_1 * vec3<f32>(h_7.t_0));
            }
            else
            {
                left_4 = left_2;
            }
            if(((x_13.rough_0) > 0.039999999105930328f))
            {
                var _S160 : vec3<f32> = facet_0(x_13.n_10, x_13.rough_0 * x_13.rough_0, v_11);
                n_13 = _S160;
            }
            else
            {
                n_13 = x_13.n_10;
            }
            if(x_13.out_0)
            {
                k_10 = x_13.bends_0;
            }
            else
            {
                k_10 = 1.0f / x_13.bends_0;
            }
            var _S161 : f32 = max(dot(n_13, v_11), 9.9999997473787516e-05f);
            var in2_0 : f32 = 1.0f - k_10 * k_10 * (1.0f - _S161 * _S161);
            var f_5 : f32;
            if((in2_0 > 0.0f))
            {
                var z_5 : f32 = sqrt(in2_0);
                var _S162 : f32 = k_10 * _S161;
                var a_11 : f32 = (_S162 - z_5) / (_S162 + z_5);
                var _S163 : f32 = k_10 * z_5;
                var b_11 : f32 = (_S161 - _S163) / (_S161 + _S163);
                f_5 = 0.5f * (a_11 * a_11 + b_11 * b_11);
            }
            else
            {
                f_5 = 1.0f;
            }
            var _S164 : bool = (i_5 < u32(2));
            var often_0 : f32;
            if(_S164)
            {
                often_0 = clamp(f_5, 0.25f, max(f_5, 0.75f));
            }
            else
            {
                often_0 = f_5;
            }
            var _S165 : f32;
            if(_S164)
            {
                _S165 = turn_3[i_5];
            }
            else
            {
                var _S166 : f32 = chance_0();
                _S165 = _S166;
            }
            if((_S165 < often_0))
            {
                var left_6 : vec3<f32> = left_4 * vec3<f32>((f_5 / often_0));
                if(sent_0)
                {
                    sent_1 = true;
                }
                else
                {
                    sent_1 = clear_1;
                }
                var _S167 : vec3<f32> = reflect(_S146, n_13);
                left_3 = x_13.p_9 + x_13.flat_0 * vec3<f32>(on_0);
                light_7 = _S167;
                left_5 = left_6;
            }
            else
            {
                var left_7 : vec3<f32> = left_4 * vec3<f32>(((1.0f - f_5) / (1.0f - often_0)));
                var _S168 : vec3<f32> = normalize(_S146 * vec3<f32>(k_10) + n_13 * vec3<f32>((k_10 * _S161 - sqrt(in2_0))));
                var _S169 : vec3<f32> = x_13.p_9 - x_13.flat_0 * vec3<f32>(on_0);
                if(!x_13.out_0)
                {
                    left_3 = left_7 * x_13.ink_4;
                }
                else
                {
                    left_3 = left_7;
                }
                var _S170 : vec3<f32> = left_3;
                left_3 = _S169;
                light_7 = _S168;
                sent_1 = sent_0;
                left_5 = _S170;
            }
            b_10.was_2 = 1.0e+06f;
            left_4 = left_3;
            n_13 = light_7;
            left_3 = left_5;
            turns_1 = turns_0;
            light_7 = light_5;
        }
        else
        {
            var _S171 : vec3<f32> = x_13.p_9 + x_13.flat_0 * vec3<f32>(on_0);
            var _S172 : f32 = b_10.whole_0;
            var _S173 : vec3<f32> = lit_0(x_13, v_11, _S171, &(_S172));
            b_10.whole_0 = _S172;
            var light_8 : vec3<f32> = light_5 + left_2 * _S173;
            var _S174 : vec3<f32> = bounce_0(x_13, v_11);
            var f_6 : vec4<f32> = sends_0(x_13, v_11, _S174);
            var _S175 : f32 = f_6.w;
            if((_S175 <= 0.0f))
            {
                looked_0 = looked_1;
                light_3 = light_8;
                break;
            }
            var left_8 : vec3<f32> = left_2 * (f_6.xyz / vec3<f32>(_S175));
            b_10.was_2 = _S175;
            b_10.p_2 = _S171;
            b_10.n_3 = x_13.n_10;
            var _S176 : u32 = turns_0 + u32(1);
            left_4 = _S171;
            n_13 = _S174;
            sent_1 = sent_0;
            left_3 = left_8;
            turns_1 = _S176;
            light_7 = light_8;
        }
        if((i_5 > u32(2)))
        {
            var _S177 : f32 = min(max(left_3.x, max(left_3.y, left_3.z)), 0.94999998807907104f);
            var _S178 : f32 = chance_0();
            if((_S178 >= _S177))
            {
                looked_0 = looked_1;
                light_3 = light_7;
                break;
            }
            left_5 = left_3 / vec3<f32>(_S177);
        }
        else
        {
            left_5 = left_3;
        }
        _S145 = left_4;
        _S146 = n_13;
        looked_0 = looked_1;
        clear_0 = clear_1;
        turns_0 = turns_1;
        left_3 = left_5;
        light_3 = light_7;
        var _S152 : u32 = i_5 + u32(1);
        sent_0 = sent_1;
        i_5 = _S152;
        left_2 = left_3;
    }
    s_3.light_1 = light_3;
    if(!looked_0)
    {
        s_3.thing_1 = u32(4294967295);
    }
    return s_3;
}

struct Dot_0
{
     light_0 : vec2<u32>,
     facing_0 : u32,
     far_0 : f32,
     moved_0 : u32,
     thing_0 : u32,
     ink_1 : u32,
     luck_0 : f32,
};

fn Dot_x24init_0( light_9 : vec2<u32>,  facing_1 : u32,  far_12 : f32,  moved_3 : u32,  thing_5 : u32,  ink_5 : u32,  luck_1 : f32) -> Dot_0
{
    var _S179 : Dot_0;
    _S179.light_0 = light_9;
    _S179.facing_0 = facing_1;
    _S179.far_0 = far_12;
    _S179.moved_0 = moved_3;
    _S179.thing_0 = thing_5;
    _S179.ink_1 = ink_5;
    _S179.luck_0 = luck_1;
    return _S179;
}

fn packed_0( c_11 : vec4<f32>) -> vec2<u32>
{
    var h_8 : vec4<u32> = f32tof16_1(c_11);
    return vec2<u32>(((h_8.x) | ((((h_8.y) << (u32(16)))))), ((h_8.z) | ((((h_8.w) << (u32(16)))))));
}

fn facing_2( n_14 : vec3<f32>) -> u32
{
    var _S180 : vec3<f32> = n_14 / vec3<f32>((abs(n_14.x) + abs(n_14.y) + abs(n_14.z)));
    var _S181 : f32;
    if(((_S180.x) >= 0.0f))
    {
        _S181 = 1.0f;
    }
    else
    {
        _S181 = -1.0f;
    }
    var _S182 : f32;
    if(((_S180.y) >= 0.0f))
    {
        _S182 = 1.0f;
    }
    else
    {
        _S182 = -1.0f;
    }
    var s_4 : vec2<f32> = vec2<f32>(_S181, _S182);
    var p_15 : vec2<f32>;
    if(((_S180.z) >= 0.0f))
    {
        p_15 = _S180.xy;
    }
    else
    {
        p_15 = (vec2<f32>(1.0f) - abs(_S180.yx)) * s_4;
    }
    var _S183 : vec2<f32> = vec2<f32>(0.5f);
    var _S184 : vec2<u32> = vec2<u32>(round((p_15 * _S183 + _S183) * vec2<f32>(65535.0f)));
    return ((_S184.x) | ((((_S184.y) << (u32(16))))));
}

fn coloured_0( c_12 : vec4<f32>) -> u32
{
    var _S185 : vec4<u32> = vec4<u32>(round(sqrt(saturate(c_12)) * vec4<f32>(255.0f)));
    return ((((((_S185.x) | ((((_S185.y) << (u32(8))))))) | ((((_S185.z) << (u32(16))))))) | ((((_S185.w) << (u32(24))))));
}

@compute
@workgroup_size(8, 8, 1)
fn trace(@builtin(global_invocation_id) part_1 : vec3<u32>, @builtin(local_invocation_index) mine_1 : u32)
{
    var id_0 : vec3<u32> = part_1 + vec3<u32>(u32(0), job_0.step_0, u32(0));
    var _S186 : u32 = id_0.x;
    var _S187 : bool;
    if((_S186 >= (job_0.w_0)))
    {
        _S187 = true;
    }
    else
    {
        _S187 = ((id_0.y) >= (job_0.h_0));
    }
    if(_S187)
    {
        return;
    }
    var _S188 : u32 = id_0.y;
    dice_0 = pcg_0(_S188 * job_0.w_0 + _S186 + pcg_0(job_0.seed_0 * u32(9781) + u32(1)));
    var _S189 : vec3<f32> = vec3<f32>(vec3<i32>(i32(0)));
    var _S190 : vec3<f32> = vec3<f32>(0.0f);
    var first_2 : Seen_0 = Seen_x24init_0(_S190, _S190, _S190, 0.0f, u32(0), vec2<f32>(0.0f), false);
    first_2.thing_1 = u32(4294967295);
    first_2.n_1 = job_0.now_0.z_0.xyz;
    var _S191 : f32 = chance_0();
    var _S192 : f32 = chance_0();
    var _S193 : vec2<f32> = vec2<f32>(_S191, _S192);
    sums_0[mine_1] = vec4<f32>(vec4<i32>(i32(0)));
    var i_6 : u32 = u32(0);
    var there_0 : f32 = 0.0f;
    var ink_6 : vec3<f32> = _S189;
    loop
    {
        if((i_6 < (job_0.paths_0)))
        {
        }
        else
        {
            break;
        }
        var within_0 : vec2<f32>;
        if((job_0.paths_0) == u32(1))
        {
            var _S194 : f32 = chance_0();
            var _S195 : f32 = chance_0();
            within_0 = vec2<f32>(_S194, _S195);
        }
        else
        {
            within_0 = fract(vec2<f32>(0.5f) + vec2<f32>(f32(i_6)) * vec2<f32>(0.75487768650054932f, 0.56984031200408936f));
        }
        var q_3 : vec2<f32> = (vec2<f32>(id_0.xy) + within_0) / vec2<f32>(f32(job_0.w_0), f32(job_0.h_0)) * vec2<f32>(2.0f) - vec2<f32>(1.0f);
        var s_5 : Seen_0 = path_0(job_0.now_0.p_0.xyz, normalize(job_0.now_0.x_0.xyz * vec3<f32>((q_3.x * job_0.now_0.x_0.w)) - job_0.now_0.y_0.xyz * vec3<f32>((q_3.y * job_0.now_0.y_0.w)) - job_0.now_0.z_0.xyz), fract(_S193 + vec2<f32>(f32(i_6)) * vec2<f32>(0.81917250156402588f, 0.67104363441467285f)));
        if((s_5.thing_1) == u32(4294967295))
        {
            i_6 = i_6 + u32(1);
            continue;
        }
        if(there_0 == 0.0f)
        {
            _S187 = true;
        }
        else
        {
            if(s_5.straight_0)
            {
                _S187 = !first_2.straight_0;
            }
            else
            {
                _S187 = false;
            }
        }
        if(_S187)
        {
            first_2 = s_5;
        }
        var _S196 : f32 = there_0 + 1.0f;
        var ink_7 : vec3<f32> = ink_6 + s_5.ink_2;
        if((all((isfinite_0(s_5.light_1)))))
        {
            var _S197 : vec3<f32> = min(s_5.light_1, vec3<f32>(24.0f) * s_5.ink_2);
            var _S198 : f32 = bright_0(_S197);
            sums_0[mine_1] = sums_0[mine_1] + vec4<f32>(_S197, _S198 * _S198);
        }
        there_0 = _S196;
        ink_6 = ink_7;
        i_6 = i_6 + u32(1);
    }
    var light_10 : vec3<f32> = sums_0[mine_1].xyz;
    var square_0 : f32 = sums_0[mine_1].w;
    var k_11 : f32 = 1.0f / max(there_0, 1.0f);
    var x_14 : Dot_0 = Dot_x24init_0(vec2<u32>(u32(0)), u32(0), 0.0f, u32(0), u32(0), u32(0), 0.0f);
    var _S199 : vec3<f32> = vec3<f32>(k_11);
    var _S200 : vec3<f32> = max(ink_6 * _S199, vec3<f32>(0.019999999552965164f));
    x_14.light_0 = packed_0(vec4<f32>(light_10 * _S199 / _S200, 1.0f));
    x_14.facing_0 = facing_2(first_2.n_1);
    var _S201 : f32;
    if((there_0 > 0.0f))
    {
        _S201 = first_2.far_1;
    }
    else
    {
        _S201 = 1.0e+09f;
    }
    x_14.far_0 = _S201;
    var m_4 : vec2<u32> = f32tof16_0(first_2.moved_1);
    x_14.moved_0 = ((m_4.x) | ((((m_4.y) << (u32(16))))));
    x_14.thing_0 = first_2.thing_1;
    x_14.ink_1 = coloured_0(vec4<f32>(_S200, there_0 / f32(job_0.paths_0)));
    var mean_0 : f32 = bright_0(light_10) * k_11;
    var _S202 : f32 = bright_0(_S200);
    x_14.luck_0 = max(square_0 * k_11 - mean_0 * mean_0, 0.0f) * k_11 / max(_S202 * _S202, 9.9999997473787516e-05f);
    var _S203 : u32 = _S188 * job_0.w_0 + _S186;
    dots_0[_S203].light_0 = x_14.light_0;
    dots_0[_S203].facing_0 = x_14.facing_0;
    dots_0[_S203].far_0 = x_14.far_0;
    dots_0[_S203].moved_0 = x_14.moved_0;
    dots_0[_S203].thing_0 = x_14.thing_0;
    dots_0[_S203].ink_1 = x_14.ink_1;
    dots_0[_S203].luck_0 = x_14.luck_0;
    return;
}

//// keep
struct Eye_std140_0
{
    @align(16) x_0 : vec4<f32>,
    @align(16) y_0 : vec4<f32>,
    @align(16) z_0 : vec4<f32>,
    @align(16) p_0 : vec4<f32>,
};

struct Job_std140_0
{
    @align(16) now_0 : Eye_std140_0,
    @align(16) was_0 : Eye_std140_0,
    @align(16) sky_0 : vec4<f32>,
    @align(16) ground_0 : vec4<f32>,
    @align(16) up_0 : vec4<f32>,
    @align(16) w_0 : u32,
    @align(4) h_0 : u32,
    @align(8) paths_0 : u32,
    @align(4) seed_0 : u32,
    @align(16) lamps_0 : u32,
    @align(4) bounces_0 : u32,
    @align(8) step_0 : u32,
    @align(4) first_0 : u32,
};

@binding(0) @group(0) var<uniform> job_0 : Job_std140_0;
struct Dot_std430_0
{
    @align(8) light_0 : vec2<u32>,
    @align(8) facing_0 : u32,
    @align(4) far_0 : f32,
    @align(8) moved_0 : u32,
    @align(4) thing_0 : u32,
    @align(8) ink_0 : u32,
    @align(4) luck_0 : f32,
};

@binding(8) @group(0) var<storage, read_write> dots_0 : array<Dot_std430_0>;

@binding(11) @group(0) var<storage, read_write> to_0 : array<vec2<u32>>;

@binding(9) @group(0) var<storage, read> before_0 : array<Dot_std430_0>;

@binding(10) @group(0) var<storage, read_write> from_0 : array<vec2<u32>>;

fn f32tof16_0( value_0 : vec4<f32>) -> vec4<u32>
{
    var result_0 : vec4<u32>;
    result_0[i32(0)] = (pack2x16float(vec2f((value_0[i32(0)]),0.0)));
    result_0[i32(1)] = (pack2x16float(vec2f((value_0[i32(1)]),0.0)));
    result_0[i32(2)] = (pack2x16float(vec2f((value_0[i32(2)]),0.0)));
    result_0[i32(3)] = (pack2x16float(vec2f((value_0[i32(3)]),0.0)));
    return result_0;
}

fn f16tof32_0( value_1 : vec2<u32>) -> vec2<f32>
{
    var result_1 : vec2<f32>;
    result_1[i32(0)] = (unpack2x16float((value_1[i32(0)])).x);
    result_1[i32(1)] = (unpack2x16float((value_1[i32(1)])).x);
    return result_1;
}

fn f16tof32_1( value_2 : vec4<u32>) -> vec4<f32>
{
    var result_2 : vec4<f32>;
    result_2[i32(0)] = (unpack2x16float((value_2[i32(0)])).x);
    result_2[i32(1)] = (unpack2x16float((value_2[i32(1)])).x);
    result_2[i32(2)] = (unpack2x16float((value_2[i32(2)])).x);
    result_2[i32(3)] = (unpack2x16float((value_2[i32(3)])).x);
    return result_2;
}

fn opened_0( p_1 : vec2<u32>) -> vec4<f32>
{
    var _S1 : u32 = p_1.x;
    var _S2 : u32 = p_1.y;
    return f16tof32_1(vec4<u32>((_S1 & (u32(65535))), (_S1 >> (u32(16))), (_S2 & (u32(65535))), (_S2 >> (u32(16)))));
}

fn bright_0( c_0 : vec3<f32>) -> f32
{
    return dot(c_0, vec3<f32>(0.30000001192092896f, 0.60000002384185791f, 0.10000000149011612f));
}

fn faces_0( u_0 : u32) -> vec3<f32>
{
    var p_2 : vec2<f32> = vec2<f32>(f32((u_0 & (u32(65535)))), f32((u_0 >> (u32(16))))) / vec2<f32>(65535.0f) * vec2<f32>(2.0f) - vec2<f32>(1.0f);
    var _S3 : vec3<f32> = vec3<f32>(p_2, 1.0f - abs(p_2.x) - abs(p_2.y));
    var n_0 : vec3<f32> = _S3;
    var t_0 : f32 = saturate(- _S3.z);
    var _S4 : f32;
    if(((_S3.x) >= 0.0f))
    {
        _S4 = - t_0;
    }
    else
    {
        _S4 = t_0;
    }
    n_0[i32(0)] = n_0[i32(0)] + _S4;
    if(((n_0.y) >= 0.0f))
    {
        _S4 = - t_0;
    }
    else
    {
        _S4 = t_0;
    }
    n_0[i32(1)] = n_0[i32(1)] + _S4;
    return normalize(n_0);
}

fn packed_0( c_1 : vec4<f32>) -> vec2<u32>
{
    var h_1 : vec4<u32> = f32tof16_0(c_1);
    return vec2<u32>(((h_1.x) | ((((h_1.y) << (u32(16)))))), ((h_1.z) | ((((h_1.w) << (u32(16)))))));
}

@compute
@workgroup_size(8, 8, 1)
fn keep(@builtin(global_invocation_id) id_0 : vec3<u32>)
{
    var most_0 : vec3<f32>;
    var alike_0 : f32;
    var _S5 : u32 = id_0.x;
    var unsure_0 : bool;
    if((_S5 >= (job_0.w_0)))
    {
        unsure_0 = true;
    }
    else
    {
        unsure_0 = ((id_0.y) >= (job_0.h_0));
    }
    if(unsure_0)
    {
        return;
    }
    var _S6 : vec2<i32> = vec2<i32>(id_0.xy);
    var size_0 : vec2<i32> = vec2<i32>(i32(job_0.w_0), i32(job_0.h_0));
    var at_0 : u32 = id_0.y * job_0.w_0 + _S5;
    var x_1 : Dot_std430_0 = dots_0[at_0];
    var c_2 : vec3<f32> = opened_0(dots_0[at_0].light_0).xyz;
    var _S7 : vec3<f32> = vec3<f32>(vec3<i32>(i32(0)));
    if((dots_0[at_0].thing_0) == u32(4294967295))
    {
        to_0[at_0] = x_1.light_0;
        return;
    }
    var most_1 : vec3<f32> = _S7;
    var next_0 : vec3<f32> = _S7;
    var j_0 : i32 = i32(-1);
    var sum_0 : vec3<f32> = _S7;
    var square_0 : vec3<f32> = _S7;
    var alike_1 : f32 = 0.0f;
    var luck_1 : f32 = x_1.luck_0;
    loop
    {
        if((j_0 <= i32(1)))
        {
        }
        else
        {
            break;
        }
        most_0 = most_1;
        var next_1 : vec3<f32> = next_0;
        var i_0 : i32 = i32(-1);
        alike_0 = alike_1;
        var luck_2 : f32 = luck_1;
        loop
        {
            if((i_0 <= i32(1)))
            {
            }
            else
            {
                break;
            }
            var s_0 : vec2<i32> = clamp(_S6 + vec2<i32>(i_0, j_0), vec2<i32>(i32(0)), size_0 - vec2<i32>(i32(1)));
            var y_1 : Dot_std430_0 = dots_0[u32(s_0.y) * job_0.w_0 + u32(s_0.x)];
            var k_0 : vec3<f32> = opened_0(dots_0[u32(s_0.y) * job_0.w_0 + u32(s_0.x)].light_0).xyz;
            var sum_1 : vec3<f32> = sum_0 + k_0;
            var square_1 : vec3<f32> = square_0 + k_0 * k_0;
            if((dots_0[u32(s_0.y) * job_0.w_0 + u32(s_0.x)].thing_0) == (x_1.thing_0))
            {
                if(i_0 != i32(0))
                {
                    unsure_0 = true;
                }
                else
                {
                    unsure_0 = j_0 != i32(0);
                }
            }
            else
            {
                unsure_0 = false;
            }
            if(unsure_0)
            {
                var _S8 : f32 = bright_0(k_0);
                var most_2 : vec3<f32>;
                var next_2 : vec3<f32>;
                if((_S8 > (bright_0(most_0))))
                {
                    most_2 = k_0;
                    next_2 = most_0;
                }
                else
                {
                    if((_S8 > (bright_0(next_1))))
                    {
                        most_2 = k_0;
                    }
                    else
                    {
                        most_2 = next_1;
                    }
                    var _S9 : vec3<f32> = most_2;
                    most_2 = most_0;
                    next_2 = _S9;
                }
                var _S10 : f32 = alike_0 + 1.0f;
                var luck_3 : f32 = luck_2 + y_1.luck_0;
                most_0 = most_2;
                next_1 = next_2;
                alike_0 = _S10;
                luck_2 = luck_3;
            }
            i_0 = i_0 + i32(1);
            sum_0 = sum_1;
            square_0 = square_1;
        }
        var _S11 : i32 = j_0 + i32(1);
        most_1 = most_0;
        next_0 = next_1;
        j_0 = _S11;
        alike_1 = alike_0;
        luck_1 = luck_2;
    }
    if((job_0.paths_0) == u32(1))
    {
        unsure_0 = true;
    }
    else
    {
        unsure_0 = ((sqrt(x_1.luck_0)) > (0.20000000298023224f * bright_0(c_2)));
    }
    if(unsure_0)
    {
        unsure_0 = (alike_1 > 3.0f);
    }
    else
    {
        unsure_0 = false;
    }
    if(unsure_0)
    {
        unsure_0 = ((bright_0(c_2)) > (bright_0(next_0)));
    }
    else
    {
        unsure_0 = false;
    }
    if(unsure_0)
    {
        most_0 = next_0;
    }
    else
    {
        most_0 = c_2;
    }
    var _S12 : vec3<f32> = vec3<f32>(9.0f);
    var many_0 : vec3<f32> = sum_0 / _S12;
    if(((job_0.paths_0) > u32(1)))
    {
        luck_1 = luck_1 / (alike_1 + 1.0f);
    }
    else
    {
        luck_1 = bright_0(max(square_0 / _S12 - many_0 * many_0, _S7));
    }
    var _S13 : vec2<i32> = vec2<i32>(round(f16tof32_0(vec2<u32>(((x_1.moved_0) & (u32(65535))), ((x_1.moved_0) >> (u32(16))))) * vec2<f32>(size_0) + vec2<f32>(_S6)));
    if((job_0.first_0) == u32(0))
    {
        unsure_0 = (all(((_S13 >= vec2<i32>(i32(0))))));
    }
    else
    {
        unsure_0 = false;
    }
    if(unsure_0)
    {
        unsure_0 = (all(((_S13 < size_0))));
    }
    else
    {
        unsure_0 = false;
    }
    if(unsure_0)
    {
        var b_0 : u32 = u32(_S13.y) * job_0.w_0 + u32(_S13.x);
        var y_2 : Dot_std430_0 = before_0[b_0];
        if((y_2.thing_0) == (x_1.thing_0))
        {
            unsure_0 = ((dot(faces_0(y_2.facing_0), faces_0(x_1.facing_0))) > 0.80000001192092896f);
        }
        else
        {
            unsure_0 = false;
        }
        if(unsure_0)
        {
            var sum_2 : vec3<f32> = sum_0 / _S12;
            var wide_0 : vec3<f32> = sqrt(max(square_0 / _S12 - sum_2 * sum_2, _S7)) * vec3<f32>(2.5f) + vec3<f32>(0.019999999552965164f);
            var old_0 : vec4<f32> = opened_0(from_0[b_0]);
            var _S14 : f32 = min(old_0.w + 1.0f, 24.0f);
            var _S15 : vec3<f32> = mix(clamp(old_0.xyz, sum_2 - wide_0, sum_2 + wide_0), most_0, vec3<f32>((1.0f / _S14)));
            alike_0 = _S14;
            most_0 = _S15;
        }
        else
        {
            alike_0 = 1.0f;
        }
    }
    else
    {
        alike_0 = 1.0f;
    }
    dots_0[at_0].moved_0 = (bitcast<u32>((sqrt(luck_1 / alike_0))));
    to_0[at_0] = packed_0(vec4<f32>(most_0, alike_0));
    return;
}

//// share
struct Eye_std140_0
{
    @align(16) x_0 : vec4<f32>,
    @align(16) y_0 : vec4<f32>,
    @align(16) z_0 : vec4<f32>,
    @align(16) p_0 : vec4<f32>,
};

struct Job_std140_0
{
    @align(16) now_0 : Eye_std140_0,
    @align(16) was_0 : Eye_std140_0,
    @align(16) sky_0 : vec4<f32>,
    @align(16) ground_0 : vec4<f32>,
    @align(16) up_0 : vec4<f32>,
    @align(16) w_0 : u32,
    @align(4) h_0 : u32,
    @align(8) paths_0 : u32,
    @align(4) seed_0 : u32,
    @align(16) lamps_0 : u32,
    @align(4) bounces_0 : u32,
    @align(8) step_0 : u32,
    @align(4) first_0 : u32,
};

@binding(0) @group(0) var<uniform> job_0 : Job_std140_0;
struct Dot_std430_0
{
    @align(8) light_0 : vec2<u32>,
    @align(8) facing_0 : u32,
    @align(4) far_0 : f32,
    @align(8) moved_0 : u32,
    @align(4) thing_0 : u32,
    @align(8) ink_0 : u32,
    @align(4) luck_0 : f32,
};

@binding(8) @group(0) var<storage, read_write> dots_0 : array<Dot_std430_0>;

@binding(10) @group(0) var<storage, read_write> from_0 : array<vec2<u32>>;

@binding(11) @group(0) var<storage, read_write> to_0 : array<vec2<u32>>;

fn f32tof16_0( value_0 : vec4<f32>) -> vec4<u32>
{
    var result_0 : vec4<u32>;
    result_0[i32(0)] = (pack2x16float(vec2f((value_0[i32(0)]),0.0)));
    result_0[i32(1)] = (pack2x16float(vec2f((value_0[i32(1)]),0.0)));
    result_0[i32(2)] = (pack2x16float(vec2f((value_0[i32(2)]),0.0)));
    result_0[i32(3)] = (pack2x16float(vec2f((value_0[i32(3)]),0.0)));
    return result_0;
}

const near_0 : array<f32, i32(3)> = array<f32, i32(3)>( 0.375f, 0.25f, 0.0625f );
fn f16tof32_0( value_1 : vec4<u32>) -> vec4<f32>
{
    var result_1 : vec4<f32>;
    result_1[i32(0)] = (unpack2x16float((value_1[i32(0)])).x);
    result_1[i32(1)] = (unpack2x16float((value_1[i32(1)])).x);
    result_1[i32(2)] = (unpack2x16float((value_1[i32(2)])).x);
    result_1[i32(3)] = (unpack2x16float((value_1[i32(3)])).x);
    return result_1;
}

fn opened_0( p_1 : vec2<u32>) -> vec4<f32>
{
    var _S1 : u32 = p_1.x;
    var _S2 : u32 = p_1.y;
    return f16tof32_0(vec4<u32>((_S1 & (u32(65535))), (_S1 >> (u32(16))), (_S2 & (u32(65535))), (_S2 >> (u32(16)))));
}

fn faces_0( u_0 : u32) -> vec3<f32>
{
    var p_2 : vec2<f32> = vec2<f32>(f32((u_0 & (u32(65535)))), f32((u_0 >> (u32(16))))) / vec2<f32>(65535.0f) * vec2<f32>(2.0f) - vec2<f32>(1.0f);
    var _S3 : vec3<f32> = vec3<f32>(p_2, 1.0f - abs(p_2.x) - abs(p_2.y));
    var n_0 : vec3<f32> = _S3;
    var t_0 : f32 = saturate(- _S3.z);
    var _S4 : f32;
    if(((_S3.x) >= 0.0f))
    {
        _S4 = - t_0;
    }
    else
    {
        _S4 = t_0;
    }
    n_0[i32(0)] = n_0[i32(0)] + _S4;
    if(((n_0.y) >= 0.0f))
    {
        _S4 = - t_0;
    }
    else
    {
        _S4 = t_0;
    }
    n_0[i32(1)] = n_0[i32(1)] + _S4;
    return normalize(n_0);
}

fn bright_0( c_0 : vec3<f32>) -> f32
{
    return dot(c_0, vec3<f32>(0.30000001192092896f, 0.60000002384185791f, 0.10000000149011612f));
}

fn packed_0( c_1 : vec4<f32>) -> vec2<u32>
{
    var h_1 : vec4<u32> = f32tof16_0(c_1);
    return vec2<u32>(((h_1.x) | ((((h_1.y) << (u32(16)))))), ((h_1.z) | ((((h_1.w) << (u32(16)))))));
}

@compute
@workgroup_size(8, 8, 1)
fn share(@builtin(global_invocation_id) id_0 : vec3<u32>)
{
    var _S5 : u32 = id_0.x;
    var _S6 : bool;
    if((_S5 >= (job_0.w_0)))
    {
        _S6 = true;
    }
    else
    {
        _S6 = ((id_0.y) >= (job_0.h_0));
    }
    if(_S6)
    {
        return;
    }
    var _S7 : vec2<i32> = vec2<i32>(id_0.xy);
    var _S8 : vec2<i32> = vec2<i32>(i32(job_0.w_0), i32(job_0.h_0));
    var at_0 : u32 = id_0.y * job_0.w_0 + _S5;
    var x_1 : Dot_std430_0 = dots_0[at_0];
    var c_2 : vec4<f32> = opened_0(from_0[at_0]);
    if((dots_0[at_0].thing_0) == u32(4294967295))
    {
        to_0[at_0] = from_0[at_0];
        return;
    }
    var _S9 : vec3<f32> = faces_0(x_1.facing_0);
    var _S10 : vec3<f32> = c_2.xyz;
    var _S11 : vec3<f32> = _S10 * vec3<f32>(0.140625f);
    var l_0 : f32 = bright_0(_S10);
    var _S12 : f32 = 4.0f * (bitcast<f32>((x_1.moved_0))) / sqrt(f32(job_0.step_0)) + 0.0099999997764825821f * l_0 + 9.9999997473787516e-05f;
    var j_0 : i32 = i32(-2);
    var sum_0 : vec3<f32> = _S11;
    var all_0 : f32 = 0.140625f;
    loop
    {
        if((j_0 <= i32(2)))
        {
        }
        else
        {
            break;
        }
        var i_0 : i32 = i32(-2);
        var sum_1 : vec3<f32> = sum_0;
        var all_1 : f32 = all_0;
        loop
        {
            if((i_0 <= i32(2)))
            {
            }
            else
            {
                break;
            }
            var q_0 : vec2<i32> = _S7 + vec2<i32>(i_0, j_0) * vec2<i32>(i32(job_0.step_0));
            if(i_0 == i32(0))
            {
                _S6 = j_0 == i32(0);
            }
            else
            {
                _S6 = false;
            }
            var _S13 : bool;
            if(_S6)
            {
                _S13 = true;
            }
            else
            {
                _S13 = (any(((q_0 < vec2<i32>(i32(0))))));
            }
            var _S14 : bool;
            if(_S13)
            {
                _S14 = true;
            }
            else
            {
                _S14 = (any(((q_0 >= _S8))));
            }
            if(_S14)
            {
                i_0 = i_0 + i32(1);
                continue;
            }
            var k_0 : u32 = u32(q_0.y) * job_0.w_0 + u32(q_0.x);
            var y_1 : Dot_std430_0 = dots_0[k_0];
            if((dots_0[k_0].thing_0) != (x_1.thing_0))
            {
                i_0 = i_0 + i32(1);
                continue;
            }
            var d_0 : vec3<f32> = opened_0(from_0[k_0]).xyz;
            var w_1 : f32 = near_0[abs(i_0)] * near_0[abs(j_0)] * pow(saturate(dot(_S9, faces_0(y_1.facing_0))), 64.0f) * exp(- abs(x_1.far_0 - y_1.far_0) / (x_1.far_0 * 0.019999999552965164f * f32(job_0.step_0) + 9.9999997473787516e-05f) - abs(l_0 - bright_0(d_0)) / _S12);
            var all_2 : f32 = all_1 + w_1;
            sum_1 = sum_1 + d_0 * vec3<f32>(w_1);
            all_1 = all_2;
            i_0 = i_0 + i32(1);
        }
        j_0 = j_0 + i32(1);
        sum_0 = sum_1;
        all_0 = all_1;
    }
    to_0[at_0] = packed_0(vec4<f32>(sum_0 / vec3<f32>(all_0), c_2.w));
    return;
}

//// show
struct Eye_std140_0
{
    @align(16) x_0 : vec4<f32>,
    @align(16) y_0 : vec4<f32>,
    @align(16) z_0 : vec4<f32>,
    @align(16) p_0 : vec4<f32>,
};

struct Job_std140_0
{
    @align(16) now_0 : Eye_std140_0,
    @align(16) was_0 : Eye_std140_0,
    @align(16) sky_0 : vec4<f32>,
    @align(16) ground_0 : vec4<f32>,
    @align(16) up_0 : vec4<f32>,
    @align(16) w_0 : u32,
    @align(4) h_0 : u32,
    @align(8) paths_0 : u32,
    @align(4) seed_0 : u32,
    @align(16) lamps_0 : u32,
    @align(4) bounces_0 : u32,
    @align(8) step_0 : u32,
    @align(4) first_0 : u32,
};

@binding(0) @group(0) var<uniform> job_0 : Job_std140_0;
struct Dot_std430_0
{
    @align(8) light_0 : vec2<u32>,
    @align(8) facing_0 : u32,
    @align(4) far_0 : f32,
    @align(8) moved_0 : u32,
    @align(4) thing_0 : u32,
    @align(8) ink_0 : u32,
    @align(4) luck_0 : f32,
};

@binding(8) @group(0) var<storage, read_write> dots_0 : array<Dot_std430_0>;

@binding(10) @group(0) var<storage, read_write> from_0 : array<vec2<u32>>;

@binding(12) @group(0) var shown_0 : texture_storage_2d<rgba16float, write>;

@binding(13) @group(0) var depth_0 : texture_storage_2d<r32float, write>;

fn f16tof32_0( value_0 : vec4<u32>) -> vec4<f32>
{
    var result_0 : vec4<f32>;
    result_0[i32(0)] = (unpack2x16float((value_0[i32(0)])).x);
    result_0[i32(1)] = (unpack2x16float((value_0[i32(1)])).x);
    result_0[i32(2)] = (unpack2x16float((value_0[i32(2)])).x);
    result_0[i32(3)] = (unpack2x16float((value_0[i32(3)])).x);
    return result_0;
}

fn colour_0( u_0 : u32) -> vec4<f32>
{
    var c_0 : vec4<f32> = vec4<f32>(f32((u_0 & (u32(255)))), f32((((u_0 >> (u32(8)))) & (u32(255)))), f32((((u_0 >> (u32(16)))) & (u32(255)))), f32((u_0 >> (u32(24))))) / vec4<f32>(255.0f);
    return c_0 * c_0;
}

fn opened_0( p_1 : vec2<u32>) -> vec4<f32>
{
    var _S1 : u32 = p_1.x;
    var _S2 : u32 = p_1.y;
    return f16tof32_0(vec4<u32>((_S1 & (u32(65535))), (_S1 >> (u32(16))), (_S2 & (u32(65535))), (_S2 >> (u32(16)))));
}

@compute
@workgroup_size(8, 8, 1)
fn show(@builtin(global_invocation_id) id_0 : vec3<u32>)
{
    var _S3 : u32 = id_0.x;
    var _S4 : bool;
    if((_S3 >= (job_0.w_0)))
    {
        _S4 = true;
    }
    else
    {
        _S4 = ((id_0.y) >= (job_0.h_0));
    }
    if(_S4)
    {
        return;
    }
    var at_0 : u32 = id_0.y * job_0.w_0 + _S3;
    var x_1 : Dot_std430_0 = dots_0[at_0];
    var ink_1 : vec4<f32> = colour_0(dots_0[at_0].ink_0);
    var _S5 : vec2<u32> = id_0.xy;
    var q_0 : vec2<f32> = (vec2<f32>(_S5) + vec2<f32>(0.5f)) / vec2<f32>(f32(job_0.w_0), f32(job_0.h_0)) * vec2<f32>(2.0f) - vec2<f32>(1.0f);
    var slant_0 : f32 = 1.0f / length(vec3<f32>(q_0.x * job_0.now_0.x_0.w, q_0.y * job_0.now_0.y_0.w, 1.0f));
    textureStore((shown_0), (_S5), (vec4<f32>(opened_0(from_0[at_0]).xyz * ink_1.xyz, ink_1.w)));
    var _S6 : f32;
    if((x_1.thing_0) == u32(4294967295))
    {
        _S6 = 1.0e+09f;
    }
    else
    {
        _S6 = x_1.far_0 * slant_0;
    }
    textureStore((depth_0), (_S5), vec4<f32>((_S6), 0, 0, 1));
    return;
}

`;var m_=[1,2,4,8,16],b_=52;async function L_(h,j,Y,y){let V=y?m_.slice(0,4):m_,U=l_(),u=typeof U==="string"?void 0:U,H=d_(!u),G=Object.fromEntries(await Promise.all(Object.entries(g_(x_)).filter(([f])=>f!=="trace"||!u).map(async([f,n])=>[f,await S.createComputePipelineAsync({layout:"auto",compute:{module:S.createShaderModule({code:n})}})]))),q=GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST,P=new Map,A=(f,n)=>{if(u)return u.put(f,n);let e=P.get(f);if(!e||e.size<n.byteLength)e?.destroy(),e=S.createBuffer({size:n.byteLength,usage:q}),P.set(f,e);S.queue.writeBuffer(e,0,n)},k=h*j,v=(f)=>S.createBuffer({size:k*f,usage:q}),p=()=>S.createBuffer({size:32,usage:q}),g=y?[v(32),v(32)]:[v(32),p()],O=y?[v(8),v(8)]:[v(8),p()],[i,z]=[v(8),v(8)],E=y?void 0:await S_(h,j,g[0],O[0]),X=Y??(y?1:E?8:16),c=[0,...V].map(()=>S.createBuffer({size:b_*4,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST})),d=["rgba16float","r32float"].map((f)=>S.createTexture({size:[h,j],format:f,usage:GPUTextureUsage.STORAGE_BINDING|GPUTextureUsage.TEXTURE_BINDING})),M=(f,n)=>S.createBindGroup({layout:G[f].getBindGroupLayout(0),entries:Object.entries(n).map(([e,o])=>({binding:+e,resource:o instanceof GPUBuffer?{buffer:o}:o.createView()}))}),[I,Q]=d.map((f,n)=>{let e=new jt(f);return e.minFilter=e.magFilter=B,e.generateMipmaps=!1,e.type=n?L:F,e}),r_=V0.xy.toVar(),a_=St(I).load(r_),Z=new es({transparent:!0,blending:Pe,blendSrc:At,blendDst:rt});Z.vertexNode=Se(z0.xy,0.5,1),Z.outputNode=Se(Ut(a_.rgb).mul(a_.a),a_.a),Z.depthNode=H0(St(Q).load(r_).r.negate(),D0,B0);let x=new D(new Je(2,2),Z);x.frustumCulled=!1,x.userData.rays=!0;let R=0,K,t_=32,_=(f)=>{let n=f.matrixWorld.elements,e=Math.tan(f.fov*Math.PI/360)/f.zoom;return[...n.slice(0,3),e*f.aspect,...n.slice(4,7),e,...n.slice(8,11),0,...n.slice(12,15),0]};return{by:u?`${u.name}'s own ray tracing`:`WebGPU (${U})`,laid:x,async trace(f,n){let e=H(f),o=_(n),s=new Float32Array(b_),r=new Uint32Array(s.buffer);if(s.set([...o,...K??o,...e.sky,0,...e.ground,e.lets?1:0,...e.up,0]),r.set([h,j,X,y?R:0,e.lamps[19]?e.lamps.length/20:0,6,0,K&&y?0:1],44),K=o,e.points)A(2,e.points);if(e.triangles)A(3,e.triangles);if(e.points&&u)u.shapes(e.shapes);if(e.pictures)A(7,e.pictures);if(!u)A(1,e.boxes);A(4,e.things),A(5,e.stuffs),A(6,e.lamps);let b=y?R%2:0,w=g[b];if(u)S.queue.writeBuffer(w,0,await u.trace(r,h,j));else{let e_=M("trace",{0:c[0],...Object.fromEntries([1,2,3,4,5,6,7].map((T)=>[T,P.get(T)])),8:w});for(let T=0;T<j;){r[50]=T,S.queue.writeBuffer(c[0],0,s);let i_=S.createCommandEncoder(),v_=i_.beginComputePass(),u_=Math.min(t_,j-T),y_=performance.now();if(v_.setPipeline(G.trace),v_.setBindGroup(0,e_),v_.dispatchWorkgroups(Math.ceil(h/8),Math.ceil(u_/8)),v_.end(),S.queue.submit([i_.finish()]),T+=u_,y&&t_>=j)break;await S.queue.onSubmittedWorkDone();let w_=performance.now()-y_;t_=Math.max(8,Math.min(j+7,t_*Math.min(4,100/w_))&-8)}}V.forEach((e_,T)=>{r[50]=e_,S.queue.writeBuffer(c[T+1],0,s)});let f_=S.createCommandEncoder(),__=f_.beginComputePass(),J=(e_,T)=>{__.setPipeline(G[e_]),__.setBindGroup(0,M(e_,T)),__.dispatchWorkgroups(Math.ceil(h/8),Math.ceil(j/8))},W=O[b];if(E)E.clean();else J("keep",{0:c[1],8:w,9:g[1-b],10:O[1-b],11:W}),V.forEach((e_,T)=>{let i_=T%2?z:i;J("share",{0:c[T+1],8:w,10:W,11:i_}),W=i_});J("show",{0:c[1],8:w,10:W,12:d[0],13:d[1]}),__.end(),S.queue.submit([f_.finish()]),R++},draw(f,n){let e=[];f.traverse((r)=>{if(!(r.isMesh||r.isLight)||r===x||r.userData.surface||!r.layers.isEnabled(0))return;r.layers.disable(0),e.push(r)});let s=(f.userData.kids??[]).findIndex((r)=>r.isObject3D&&!r.isLight&&!r.isCamera);x.renderOrder=s-0.5;for(let r of a.surfaces)if(r.el.props.depth!==void 0)r.mesh.renderOrder=Math.max(r.mesh.renderOrder,s);n();for(let r of e)r.layers.enable(0)},end(){x.removeFromParent(),E?.end();for(let f of[...P.values(),...g,...O,...c,...d,i,z])f.destroy()}}}export{L_ as rays};
