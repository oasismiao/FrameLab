"""Convert idealo's MobileNet AVA Keras 2.1.6 parameters to inference-only ONNX."""
import hashlib,sys,h5py,numpy as np,onnx
from onnx import helper as h,numpy_helper as nh, TensorProto as T
from pathlib import Path
path=Path(sys.argv[1])
assert hashlib.sha256(path.read_bytes()).hexdigest()=='e563ad91b3d47410e45f7238f07ab8f6abd1bd0c4b18a4b0af9c681a21a91cb2'
f=h5py.File(path)
def tensor(layer,name):
    return f[layer][layer][name+':0'][...]
nodes=[]
params=[]
def const(name,x):
    params.append(nh.from_array(np.array(x,dtype='float32'),name))
    return name
const('zero',0)
const('six',6)
def conv(x,name,s=1,dw=False):
    y=tensor(name,'depthwise_kernel' if dw else 'kernel')
    w=y.transpose(2,3,0,1) if dw else y.transpose(3,2,0,1)
    # Keras 2.1.6 MobileNet adds symmetric padding before every 3x3 convolution.
    p=1 if y.shape[0]==3 else 0
    bn=name+'_bn'
    nodes.append(h.make_node('Conv',[x,const(name+'_w',w)],[name],strides=[s,s],pads=[p]*4,group=w.shape[0] if dw else 1))
    nodes.append(h.make_node('BatchNormalization',[name]+[const(bn+k,tensor(bn,k)) for k in ('gamma','beta','moving_mean','moving_variance')],[bn],epsilon=.001))
    nodes.append(h.make_node('Clip',[bn,'zero','six'],[name+'_relu']))
    return name+'_relu'
x=conv('rgb','conv1',2)
for i in range(1,14):
    x=conv(x,'conv_dw_'+str(i),2 if i in [2,4,6,12] else 1,True)
    x=conv(x,'conv_pw_'+str(i))
nodes.extend([h.make_node('GlobalAveragePool',[x],['pool']),h.make_node('Flatten',['pool'],['features']),
 h.make_node('Gemm',['features',const('W',tensor('dense_1','kernel')),const('B',tensor('dense_1','bias'))],['logits']),
 h.make_node('Softmax',['logits'],['scores'],axis=1)])
graph=h.make_graph(nodes,'idealo-NIMA-AVA',[h.make_tensor_value_info('rgb',T.FLOAT,[1,3,224,224])],[h.make_tensor_value_info('scores',T.FLOAT,[1,10])],params)
m=h.make_model(graph,opset_imports=[h.make_opsetid('',13)],ir_version=8)
onnx.checker.check_model(m,full_check=True)
onnx.save(m,'vendor/nima.onnx')
print('ONNX verified',len(nodes))
